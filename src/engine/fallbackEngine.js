import { Chess } from 'chess.js';

const PIECE_VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };

// Piece-square tables (from White's perspective, rank 8 down to rank 1)
const PST_PAWN = [
  [0,  0,  0,  0,  0,  0,  0,  0],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [10, 10, 20, 30, 30, 20, 10, 10],
  [5,  5, 10, 28, 28, 10,  5,  5],
  [0,  0,  0, 24, 24,  0,  0,  0],
  [5, -5,-10,  0,  0,-10, -5,  5],
  [5, 10, 10,-22,-22, 10, 10,  5],
  [0,  0,  0,  0,  0,  0,  0,  0],
];

const PST_KNIGHT = [
  [-50,-40,-30,-30,-30,-30,-40,-50],
  [-40,-20,  0,  0,  0,  0,-20,-40],
  [-30,  0, 12, 18, 18, 12,  0,-30],
  [-30,  5, 16, 22, 22, 16,  5,-30],
  [-30,  0, 16, 22, 22, 16,  0,-30],
  [-30,  5, 12, 16, 16, 12,  5,-30],
  [-40,-20,  0,  5,  5,  0,-20,-40],
  [-50,-40,-30,-30,-30,-30,-40,-50],
];

const PST_BISHOP = [
  [-20,-10,-10,-10,-10,-10,-10,-20],
  [-10,  0,  0,  0,  0,  0,  0,-10],
  [-10,  0,  6, 12, 12,  6,  0,-10],
  [-10,  6,  6, 12, 12,  6,  6,-10],
  [-10,  0, 12, 12, 12, 12,  0,-10],
  [-10, 10, 10, 10, 10, 10, 10,-10],
  [-10,  6,  0,  0,  0,  0,  6,-10],
  [-20,-10,-10,-10,-10,-10,-10,-20],
];

const PST_ROOK = [
  [0,  0,  0,  0,  0,  0,  0,  0],
  [8, 14, 14, 14, 14, 14, 14,  8],
  [-5, 0,  0,  0,  0,  0,  0, -5],
  [-5, 0,  0,  0,  0,  0,  0, -5],
  [-5, 0,  0,  0,  0,  0,  0, -5],
  [-5, 0,  0,  0,  0,  0,  0, -5],
  [-5, 0,  0,  0,  0,  0,  0, -5],
  [0,  0,  0,  6,  6,  0,  0,  0],
];

const PST_QUEEN = [
  [-20,-10,-10, -5, -5,-10,-10,-20],
  [-10,  0,  0,  0,  0,  0,  0,-10],
  [-10,  0,  5,  5,  5,  5,  0,-10],
  [-5,   0,  5,  5,  5,  5,  0, -5],
  [0,    0,  5,  5,  5,  5,  0, -5],
  [-10,  5,  5,  5,  5,  5,  0,-10],
  [-10,  0,  5,  0,  0,  0,  0,-10],
  [-20,-10,-10, -5, -5,-10,-10,-20],
];

const PST_KING_MID = [
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-20,-30,-30,-40,-40,-30,-30,-20],
  [-10,-20,-20,-20,-20,-20,-20,-10],
  [20,  20,  0,  0,  0,  0, 20, 20],
  [20,  30, 10,  0,  0, 10, 30, 20],
];

const PST_KING_END = [
  [-40,-30,-20,-10,-10,-20,-30,-40],
  [-30,-10, 10, 15, 15, 10,-10,-30],
  [-20, 10, 20, 28, 28, 20, 10,-20],
  [-15, 15, 28, 35, 35, 28, 15,-15],
  [-15, 15, 28, 35, 35, 28, 15,-15],
  [-20, 10, 20, 25, 25, 20, 10,-20],
  [-30,-10,  0,  5,  5,  0,-10,-30],
  [-40,-30,-20,-15,-15,-20,-30,-40],
];

const TABLES = {
  p: PST_PAWN,
  n: PST_KNIGHT,
  b: PST_BISHOP,
  r: PST_ROOK,
  q: PST_QUEEN,
};

/**
 * Static evaluation in centipawns from White's perspective.
 */
export function evaluateBoard(chess) {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -99999 : 99999;
  }
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition() || chess.isInsufficientMaterial()) {
    return 0;
  }

  const board = chess.board();
  let nonKingMaterial = 0;
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = board[r][f];
      if (p && p.type !== 'k') nonKingMaterial += PIECE_VAL[p.type];
    }
  }
  const isEndgame = nonKingMaterial < 2600;

  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = board[r][f];
      if (!p) continue;
      const base = PIECE_VAL[p.type];
      const tableRow = p.color === 'w' ? r : 7 - r;
      let pst = 0;
      if (p.type === 'k') {
        pst = (isEndgame ? PST_KING_END : PST_KING_MID)[tableRow][f];
      } else {
        pst = TABLES[p.type][tableRow][f];
      }
      if (p.color === 'w') score += base + pst;
      else score -= base + pst;
    }
  }
  return score;
}

function orderMoves(moves) {
  return moves.sort((a, b) => {
    let sa = 0;
    let sb = 0;
    if (a.captured) sa += 10 * PIECE_VAL[a.captured] - PIECE_VAL[a.piece];
    if (b.captured) sb += 10 * PIECE_VAL[b.captured] - PIECE_VAL[b.piece];
    if (a.promotion) sa += PIECE_VAL[a.promotion];
    if (b.promotion) sb += PIECE_VAL[b.promotion];
    if (a.san.includes('+')) sa += 45;
    if (b.san.includes('+')) sb += 45;
    return sb - sa;
  });
}

function quiesce(chess, alpha, beta, maximizing, qDepth) {
  const standPat = evaluateBoard(chess);
  if (qDepth === 0 || chess.isGameOver()) return standPat;

  const captures = orderMoves(chess.moves({ verbose: true }).filter((m) => m.captured));
  if (!captures.length) return standPat;

  if (maximizing) {
    let best = standPat;
    if (best >= beta) return best;
    if (best > alpha) alpha = best;
    for (const m of captures) {
      chess.move(m);
      const val = quiesce(chess, alpha, beta, false, qDepth - 1);
      chess.undo();
      if (val > best) best = val;
      if (val > alpha) alpha = val;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = standPat;
    if (best <= alpha) return best;
    if (best < beta) beta = best;
    for (const m of captures) {
      chess.move(m);
      const val = quiesce(chess, alpha, beta, true, qDepth - 1);
      chess.undo();
      if (val < best) best = val;
      if (val < beta) beta = val;
      if (beta <= alpha) break;
    }
    return best;
  }
}

function alphabeta(chess, depth, alpha, beta, maximizing) {
  if (chess.isGameOver()) {
    const evalScore = evaluateBoard(chess);
    if (evalScore > 90000) return evalScore + depth * 10;
    if (evalScore < -90000) return evalScore - depth * 10;
    return evalScore;
  }
  if (depth === 0) {
    return quiesce(chess, alpha, beta, maximizing, 1);
  }

  const moves = orderMoves(chess.moves({ verbose: true }));
  if (maximizing) {
    let best = -Infinity;
    for (const m of moves) {
      chess.move(m);
      const val = alphabeta(chess, depth - 1, alpha, beta, false);
      chess.undo();
      if (val > best) best = val;
      if (val > alpha) alpha = val;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of moves) {
      chess.move(m);
      const val = alphabeta(chess, depth - 1, alpha, beta, true);
      chess.undo();
      if (val < best) best = val;
      if (val < beta) beta = val;
      if (beta <= alpha) break;
    }
    return best;
  }
}

/**
 * Computes top N candidate moves & White-perspective centipawn scores via JS minimax.
 * Supports personality biases for fallback offline sparring.
 */
export function fallbackAnalyze(fen, { depth = 2, multiPv = 3, personality = null } = {}) {
  const chess = new Chess(fen);
  const legal = orderMoves(chess.moves({ verbose: true }));
  if (!legal.length) {
    return { bestMove: null, evalCp: evaluateBoard(chess), candidates: [] };
  }

  const sideToMove = chess.turn();
  const maximizingAfter = sideToMove === 'b';
  const scored = [];

  for (const m of legal) {
    chess.move(m);
    let score = alphabeta(chess, Math.max(0, depth - 1), -Infinity, Infinity, maximizingAfter);

    // Apply subtle personality bias when simulating sparring bots offline
    if (personality && Math.abs(score) < 50000) {
      const sign = sideToMove === 'w' ? 1 : -1;
      if (personality === 'reckless') {
        if (m.piece === 'p' && ['f', 'g', 'h'].includes(m.from[0])) score += sign * 42;
        if (m.san.includes('+')) score += sign * 35;
      } else if (personality === 'wall') {
        if (m.piece === 'p' && ['a', 'h'].includes(m.from[0])) score += sign * 28;
        if (!m.captured && !m.san.includes('+')) score += sign * 12;
      } else if (personality === 'trickster') {
        if (m.piece === 'q' || m.piece === 'n') score += sign * 25;
        if (m.san.includes('+')) score += sign * 30;
      } else if (personality === 'grinder') {
        if (m.captured === 'q') score += sign * 85;
      }
    }

    chess.undo();
    scored.push({
      uci: `${m.from}${m.to}${m.promotion || ''}`,
      san: m.san,
      from: m.from,
      to: m.to,
      promotion: m.promotion,
      score, // White perspective
    });
  }

  scored.sort((a, b) => (sideToMove === 'w' ? b.score - a.score : a.score - b.score));
  const best = scored[0];
  return {
    bestMove: best.uci,
    bestSan: best.san,
    evalCp: best.score,
    mateIn: Math.abs(best.score) > 90000 ? Math.sign(best.score) : null,
    candidates: scored.slice(0, multiPv),
    engine: 'js-fallback',
  };
}
