import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import readline from 'node:readline';
import { Chess, SQUARES, validateFen } from 'chess.js';
import { MISSIONS } from '../src/data/campaignData.js';
import { validateAllChessContent } from '../src/utils/devContentValidator.js';

const require = createRequire(import.meta.url);
const findEngine = require('stockfish').findEngine;

function createSfRunner() {
  return new Promise((resolve) => {
    const enginePath = findEngine('lite-single');
    const child = spawn(process.execPath, [enginePath], { stdio: ['pipe', 'pipe', 'pipe'] });
    const rl = readline.createInterface({ input: child.stdout });
    const waiters = [];

    rl.on('line', (line) => {
      for (let i = waiters.length - 1; i >= 0; i--) {
        if (waiters[i](line)) {
          waiters.splice(i, 1);
        }
      }
    });

    const waitFor = (predicate) =>
      new Promise((res) => {
        waiters.push((line) => {
          if (predicate(line)) {
            res(line);
            return true;
          }
          return false;
        });
      });

    const send = (cmd) => child.stdin.write(cmd + '\n');

    waitFor((l) => l.includes('uciok'))
      .then(() => {
        send('isready');
        return waitFor((l) => l.includes('readyok'));
      })
      .then(() => {
        resolve({
          async analyze(fen, depth = 13, multipv = 3) {
            const pvMap = new Map();
            let bestUci = null;
            const chess = new Chess(fen);
            const legal = chess.moves({ verbose: true });

            const done = new Promise((res) => {
              waiters.push((line) => {
                if (line.startsWith('info ') && line.includes(' pv ')) {
                  const mpv = line.match(/\bmultipv (\d+)/);
                  const idx = mpv ? parseInt(mpv[1], 10) : 1;
                  const cp = line.match(/\bscore cp (-?\d+)/);
                  const mate = line.match(/\bscore mate (-?\d+)/);
                  const pv = line.match(/\bpv (.+)$/);
                  const uci = pv ? pv[1].trim().split(/\s+/)[0] : null;
                  const m = legal.find((x) => `${x.from}${x.to}${x.promotion || ''}` === uci);
                  pvMap.set(idx, {
                    uci,
                    san: m ? m.san : uci,
                    cp: cp ? parseInt(cp[1], 10) : null,
                    mate: mate ? parseInt(mate[1], 10) : null,
                    pv: pv ? pv[1].trim().split(/\s+/).slice(0, 4).join(' ') : '',
                  });
                } else if (line.startsWith('bestmove ')) {
                  bestUci = line.split(/\s+/)[1];
                  res();
                  return true;
                }
                return false;
              });
            });

            send(`setoption name MultiPV value ${multipv}`);
            send(`position fen ${fen}`);
            send(`go depth ${depth}`);
            await done;
            return {
              bestUci,
              pvs: Array.from(pvMap.entries())
                .sort((a, b) => a[0] - b[0])
                .map(([, v]) => v),
            };
          },
          terminate() {
            send('quit');
            child.kill();
          },
        });
      });

    send('uci');
  });
}

async function main() {
  const runner = await createSfRunner();
  let failures = 0;

  for (const mission of MISSIONS) {
    console.log(`\n=== [${mission.id}] ${mission.title} (${mission.theme}) ===`);
    let chess;
    const fenCheck = validateFen(mission.fen);
    if (!fenCheck.ok) {
      console.error(`  INVALID FEN: ${fenCheck.error}`);
      failures++;
      continue;
    }
    try {
      chess = new Chess(mission.fen);
    } catch (err) {
      console.error(`  INVALID FEN: ${err.message}`);
      failures++;
      continue;
    }
    if (chess.turn() !== mission.playerColor) {
      console.error(`  TURN MISMATCH: playerColor=${mission.playerColor}, fen turn=${chess.turn()}`);
      failures++;
    }
    for (const sq of mission.hints?.nudge?.squares || []) {
      if (!SQUARES.includes(sq)) {
        console.error(`  INVALID HINT SQUARE: ${sq}`);
        failures++;
      }
    }
    if (!mission.solution || mission.solution.length === 0) {
      console.error(`  DEAD-END BRANCH: empty solution`);
      failures++;
      continue;
    }

    for (let idx = 0; idx < mission.solution.length; idx++) {
      const step = mission.solution[idx];
      const fenNow = chess.fen();
      const analysis = await runner.analyze(fenNow, 13, 3);

      let moveObj;
      try {
        moveObj = chess.move(step.move);
      } catch (err) {
        console.error(`  Step ${idx + 1} ILLEGAL MOVE "${step.move}": ${err.message}`);
        console.error(`  SF Top 3: ${JSON.stringify(analysis.pvs)}`);
        failures++;
        break;
      }

      if (moveObj.from !== step.from || moveObj.to !== step.to || (step.promotion && moveObj.promotion !== step.promotion)) {
        console.error(`  Step ${idx + 1} COORD/PROMO MISMATCH: expected ${step.from}->${step.to}${step.promotion || ''}, got ${moveObj.from}->${moveObj.to}${moveObj.promotion || ''}`);
        failures++;
      }

      const uci = `${moveObj.from}${moveObj.to}${moveObj.promotion || ''}`;
      const pv1 = analysis.pvs[0];
      const pv2 = analysis.pvs[1];
      const matchesBest = pv1 && pv1.uci === uci;
      console.log(
        `  Step ${idx + 1}: played ${step.move} (${uci}) | SF #1=${pv1?.san} (cp=${pv1?.cp}, mate=${pv1?.mate}) | #2=${pv2?.san} (cp=${pv2?.cp}, mate=${pv2?.mate}) | match=${matchesBest}`
      );
      if (!matchesBest) {
        console.warn(`  ⚠️  WARN: intended ${step.move} is not SF #1 (${pv1?.san} -> ${pv1?.pv})`);
      }

      if (step.reply) {
        try {
          const rep = chess.move(step.reply);
          console.log(`    Reply: ${rep.san}`);
        } catch (err) {
          console.error(`    ILLEGAL REPLY "${step.reply}": ${err.message}`);
          failures++;
          break;
        }
      }
    }
  }

  runner.terminate();
  const contentReport = validateAllChessContent();
  if (!contentReport.ok) {
    failures += contentReport.errors.length;
  }
  console.log(`\nDone. Total hard failures: ${failures}`);
  process.exit(failures > 0 ? 1 : 0);
}

main();
