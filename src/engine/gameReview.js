import { Chess, validateFen } from 'chess.js';
import { translateMoveFeedback } from './chessAnalytics.js';
import { stockfishBridge } from './stockfishBridge.js';

export const SAMPLE_PGN = `1. e4 e5 2. Qh5 Nc6 3. Bc4 g6 4. Qf3 Nf6 5. g4 Nd4 6. Qd3 d5 7. exd5 Bxg4 8. c3 Bf5 9. Qg3 Nc2+`;

/** Expected score for White, 0 to 100 (the win-probability curve Lichess publishes). */
export function winPercent(cp) {
  return 100 / (1 + Math.exp(-0.00368208 * Math.max(-2000, Math.min(2000, cp ?? 0))));
}

/** How much of their expected score a player gave away with one move. */
export function winLoss(cpBefore, cpAfter, color) {
  const drop = winPercent(cpBefore) - winPercent(cpAfter);
  return Math.max(0, color === 'w' ? drop : -drop);
}

export function classifyLoss(loss) {
  if (loss >= 20) return 'blunder';
  if (loss >= 10) return 'mistake';
  if (loss >= 5) return 'inaccuracy';
  return 'good';
}

function moveAccuracy(loss) {
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));
}

/**
 * Averaging in the harmonic mean keeps one losing blunder from hiding behind
 * a run of easy moves.
 */
export function gameAccuracy(moves, color) {
  const own = moves.filter((m) => m.color === color).map((m) => m.accuracy);
  if (!own.length) return null;
  const mean = own.reduce((sum, a) => sum + a, 0) / own.length;
  const harmonic = own.length / own.reduce((sum, a) => sum + 1 / Math.max(a, 1), 0);
  return Math.round((mean + harmonic) / 2);
}

function uciOf(move) {
  return `${move.from}${move.to}${move.promotion || ''}`;
}

async function evaluate(chess, options) {
  if (chess.isCheckmate()) return { cp: chess.turn() === 'w' ? -100000 : 100000, best: null };
  if (chess.isGameOver()) return { cp: 0, best: null };
  const res = await stockfishBridge.analyze(chess.fen(), { skillLevel: 20, multiPv: 1, ...options });
  const best = chess.moves({ verbose: true }).find((m) => uciOf(m) === res.bestMove) || null;
  return { cp: res.evalCp ?? 0, best };
}

function parseInput(input) {
  const text = (input || '').trim();
  if (!text) throw new Error('Paste a game (PGN) or a position (FEN) first.');

  if (validateFen(text).ok) return { startFen: text, sans: [] };

  const game = new Chess();
  try {
    game.loadPgn(text);
  } catch {
    throw new Error('That doesn’t look like a PGN or FEN. Check the notation and try again.');
  }
  const sans = game.history();
  if (!sans.length) throw new Error('No moves found in that PGN.');
  return { startFen: game.getHeaders?.().FEN || undefined, sans };
}

/**
 * Evaluates every position of a game (or one FEN) and grades each move by how
 * much expected score it lost. Runs entirely on this device.
 */
export async function reviewGame({ input, moves }, onProgress, { signal } = {}) {
  const { startFen, sans } = moves ? { startFen: undefined, sans: moves } : parseInput(input);
  const chess = new Chess(startFen);
  const options =
    sans.length > 80 ? { depth: 9, movetime: 70 } : { depth: 11, movetime: sans.length ? 110 : 500 };

  const checkAborted = () => {
    if (signal?.aborted) throw new DOMException('Review cancelled', 'AbortError');
  };

  onProgress?.(0, sans.length);
  let before = await evaluate(chess, options);
  checkAborted();
  const positions = [{ fen: chess.fen(), cp: before.cp }];

  if (!sans.length) {
    if (!before.best) throw new Error('There are no legal moves in that position.');
    return {
      positions,
      moves: [],
      accuracy: { w: null, b: null },
      position: { fen: chess.fen(), color: chess.turn(), best: before.best },
    };
  }

  const reviewed = [];
  for (let i = 0; i < sans.length; i++) {
    const fenBefore = chess.fen();
    const moveNumber = chess.moveNumber();
    const move = chess.move(sans[i]);
    const after = await evaluate(chess, options);
    checkAborted();
    onProgress?.(i + 1, sans.length);

    const playedBest = !before.best || uciOf(before.best) === uciOf(move);
    const loss = playedBest ? 0 : winLoss(before.cp, after.cp, move.color);
    const label = classifyLoss(loss);
    const entry = {
      ply: i + 1,
      moveNumber,
      color: move.color,
      san: move.san,
      from: move.from,
      to: move.to,
      fenBefore,
      best: before.best,
      loss,
      label,
      accuracy: moveAccuracy(loss),
    };

    if (label === 'blunder' || label === 'mistake') {
      entry.reply = after.best?.san || null; // the move that punishes it
      entry.category =
        translateMoveFeedback({
          fenBefore,
          fenAfter: chess.fen(),
          move,
          playerColor: move.color,
          evalBeforeCp: before.cp,
          evalAfterCp: after.cp,
        }).category || 'Structure & Prophylaxis';
    }

    reviewed.push(entry);
    positions.push({ fen: chess.fen(), cp: after.cp });
    before = after;
  }

  return {
    positions,
    moves: reviewed,
    accuracy: { w: gameAccuracy(reviewed, 'w'), b: gameAccuracy(reviewed, 'b') },
    position: null,
  };
}
