import { Chess, validateFen } from 'chess.js';
import { explainOpponentHope, translateMoveFeedback } from './chessAnalytics.js';
import { stockfishBridge } from './stockfishBridge.js';

export const SAMPLE_AUTOPSY_PGNS = [
  {
    id: 'scholars_backfire',
    label: 'Foolish Queen Raid',
    pgn: `[Event "Blitz Collapse"]
[White "Challenger"]
[Black "Rival"]

1. e4 e5 2. Qh5 Nc6 3. Bc4 g6 4. Qf3 Nf6 5. g4 Nd4 6. Qd3 d5 7. exd5 Bxg4 8. c3 Bf5 9. Qg3 Nc2+`,
  },
  {
    id: 'greek_tragedy',
    label: 'Back-Rank Meltdown',
    pgn: `[Event "Rapid Throw"]
[White "Challenger"]
[Black "Rival"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 5. d3 d6 6. Bg5 h6 7. Bh4 g5 8. Bg3 Bg4 9. h3 Bh5 10. Nc3 Qd7 11. Nd5 Nxd5 12. Bxd5 Nd4 13. Bxb7 Rb8 14. Bd5 Nxf3+ 15. gxf3 Qxh3`,
  },
  {
    id: 'hanging_rook_fen',
    label: 'Crisis FEN (Fork Trap)',
    pgn: `r1b2rk1/ppp2p1p/3p2p1/3qp3/4N3/3P4/PPPQ1PPP/R4RK1 w - - 0 1`,
  },
];

/**
 * Scans a pasted PGN or FEN using Stockfish 19 (or offline JS minimax fallback),
 * finds the top 3 biggest evaluation swings, and generates interactive
 * "Rewrite History" boss mini-levels. Supports optional AbortSignal cancellation.
 */
export async function analyzeGameForAutopsy(rawInput, onProgress, { signal } = {}) {
  const checkAborted = () => {
    if (signal?.aborted) {
      throw new DOMException('Autopsy scan aborted', 'AbortError');
    }
  };

  const trimmed = (rawInput || '').trim();
  if (!trimmed) {
    throw new Error('Paste a PGN game or a FEN position to run an autopsy.');
  }

  // 1. Check if input is a single FEN string
  const fenCheck = validateFen(trimmed);
  if (fenCheck.ok) {
    onProgress?.(1, 1);
    const chess = new Chess(trimmed);
    const analysis = await stockfishBridge.analyze(trimmed, {
      depth: 10,
      movetime: 320,
      skillLevel: 20,
      multiPv: 2,
    });
    checkAborted();

    const bestUci = analysis.bestMove;
    const bestMoveObj = chess
      .moves({ verbose: true })
      .find((m) => `${m.from}${m.to}${m.promotion || ''}` === bestUci);

    if (!bestMoveObj) {
      throw new Error('No legal moves found in this FEN position.');
    }

    return {
      mode: 'fen',
      totalPlies: 1,
      blunders: [
        {
          id: 'autopsy-fen-1',
          ply: 1,
          moveNumber: chess.moveNumber(),
          turnColor: chess.turn(),
          fenBefore: trimmed,
          playedSan: 'Passive move',
          playedFrom: null,
          playedTo: null,
          bestSan: bestMoveObj.san,
          bestUci,
          bestFrom: bestMoveObj.from,
          bestTo: bestMoveObj.to,
          bestPromotion: bestMoveObj.promotion,
          swingCp: Math.max(180, Math.abs(analysis.evalCp || 220)),
          hopeExplanation: explainOpponentHope({
            fenBefore: trimmed,
            playedMove: bestMoveObj.san,
            bestSan: bestMoveObj.san,
            bestUci,
            blunderColor: chess.turn(),
          }),
          dnaCategory: 'Missed Forks & Tactics',
        },
      ],
    };
  }

  // 2. Parse as PGN
  const pgnGame = new Chess();
  try {
    pgnGame.loadPgn(trimmed);
  } catch {
    throw new Error('Could not parse PGN or FEN. Check move notation and try again.');
  }

  const verboseMoves = pgnGame.history({ verbose: true });
  if (!verboseMoves.length) {
    throw new Error('No moves found in PGN.');
  }

  const headers = pgnGame.getHeaders ? pgnGame.getHeaders() : {};
  let initialFen;
  if (headers.FEN) {
    const hdrCheck = validateFen(headers.FEN);
    if (!hdrCheck.ok) {
      throw new Error(`Invalid FEN header in PGN: ${hdrCheck.error || 'malformed position'}`);
    }
    initialFen = headers.FEN;
  }

  const replay = new Chess(initialFen);
  const totalPlies = Math.min(verboseMoves.length, 60);
  const depth = totalPlies > 30 ? 6 : 8;
  const movetime = totalPlies > 30 ? 75 : 110;
  const minCandidatePly = initialFen || totalPlies <= 6 ? 0 : 2;

  const evals = [];
  const initRes = await stockfishBridge.analyze(replay.fen(), {
    depth,
    movetime,
    skillLevel: 20,
    multiPv: 1,
  });
  checkAborted();
  evals.push(initRes);

  const candidates = [];

  for (let i = 0; i < totalPlies; i++) {
    checkAborted();
    onProgress?.(i + 1, totalPlies);
    const mv = verboseMoves[i];
    const fenBefore = replay.fen();
    const beforeAnalysis = evals[i];

    const moveObj = replay.move(mv.san);
    const fenAfter = replay.fen();
    const afterAnalysis = await stockfishBridge.analyze(fenAfter, {
      depth,
      movetime,
      skillLevel: 20,
      multiPv: 1,
    });
    checkAborted();
    evals.push(afterAnalysis);

    const cpBefore = beforeAnalysis?.evalCp ?? 0;
    const cpAfter = afterAnalysis?.evalCp ?? 0;
    const turnColor = mv.color;
    const swingCp = turnColor === 'w' ? cpBefore - cpAfter : cpAfter - cpBefore;

    const playedUci = `${moveObj.from}${moveObj.to}${moveObj.promotion || ''}`;
    const bestUci = beforeAnalysis?.bestMove;

    if (bestUci && bestUci !== playedUci && i >= minCandidatePly) {
      const beforeChess = new Chess(fenBefore);
      const bestObj = beforeChess
        .moves({ verbose: true })
        .find((m) => `${m.from}${m.to}${m.promotion || ''}` === bestUci);

      if (bestObj) {
        const translated = translateMoveFeedback({
          fenBefore,
          fenAfter,
          move: moveObj,
          playerColor: turnColor,
          evalBeforeCp: cpBefore,
          evalAfterCp: cpAfter,
        });

        candidates.push({
          id: `autopsy-${i + 1}`,
          ply: i + 1,
          moveNumber: Math.floor(i / 2) + 1,
          turnColor,
          fenBefore,
          playedSan: moveObj.san,
          playedFrom: moveObj.from,
          playedTo: moveObj.to,
          bestSan: bestObj.san,
          bestUci,
          bestFrom: bestObj.from,
          bestTo: bestObj.to,
          bestPromotion: bestObj.promotion,
          swingCp: Math.max(0, Math.round(swingCp)),
          hopeExplanation: explainOpponentHope({
            fenBefore,
            playedMove: moveObj.san,
            bestSan: bestObj.san,
            bestUci,
            blunderColor: turnColor,
          }),
          dnaCategory: translated.category || 'Structure & Prophylaxis',
        });
      }
    }
  }

  candidates.sort((a, b) => b.swingCp - a.swingCp);
  const big = candidates.filter((c) => c.swingCp >= 75);
  const positive = candidates.filter((c) => c.swingCp > 0);
  const top3 = (big.length >= 3 ? big : positive.length > 0 ? positive : candidates).slice(0, 3);

  if (top3.length === 0) {
    throw new Error('Clean game! Every move matched top engine recommendations.');
  }

  return {
    mode: 'pgn',
    totalPlies,
    blunders: top3,
  };
}
