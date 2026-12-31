import { Chess } from 'chess.js';

export const START_FEN = new Chess().fen();

const START_COUNTS = { p: 8, n: 2, b: 2, r: 2, q: 1 };
const POINTS = { p: 1, n: 3, b: 3, r: 5, q: 9 };

/** A saved game is its moves. Replaying them keeps repetition and undo correct. */
export function createGame(botId, color) {
  return { id: `g${Date.now()}`, botId, color, moves: [], result: null };
}

export function replayGame(moves = []) {
  const chess = new Chess();
  for (const san of moves) {
    try {
      chess.move(san);
    } catch {
      break;
    }
  }
  return chess;
}

/** Validates a game read from storage or an imported backup. */
export function normalizeGame(raw, validBotIds) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.moves)) return null;
  if (!validBotIds.has(raw.botId)) return null;
  const moves = replayGame(raw.moves.filter((m) => typeof m === 'string')).history();
  const outcome = raw.result?.outcome;
  return {
    id: String(raw.id || `g${Date.now()}`),
    botId: raw.botId,
    color: raw.color === 'b' ? 'b' : 'w',
    moves,
    result: ['win', 'loss', 'draw'].includes(outcome)
      ? { outcome, reason: String(raw.result.reason || '') }
      : null,
  };
}

/** Result from the player's point of view, or null while the game is on. */
export function getResult(chess, playerColor) {
  if (!chess.isGameOver()) return null;
  if (chess.isCheckmate()) {
    return { outcome: chess.turn() === playerColor ? 'loss' : 'win', reason: 'by checkmate' };
  }
  if (chess.isStalemate()) return { outcome: 'draw', reason: 'by stalemate' };
  if (chess.isInsufficientMaterial()) return { outcome: 'draw', reason: 'not enough pieces to win' };
  if (chess.isThreefoldRepetition()) return { outcome: 'draw', reason: 'by repetition' };
  return { outcome: 'draw', reason: 'by the 50-move rule' };
}

/** Pieces each side has captured, plus White's material lead in points. */
export function getMaterial(fen) {
  const counts = { w: {}, b: {} };
  for (const ch of fen.split(' ')[0]) {
    const type = ch.toLowerCase();
    if (!(type in START_COUNTS)) continue;
    const color = ch === type ? 'b' : 'w';
    counts[color][type] = (counts[color][type] || 0) + 1;
  }
  const capturedBy = (color) => {
    const enemy = color === 'w' ? 'b' : 'w';
    return ['q', 'r', 'b', 'n', 'p'].flatMap((type) =>
      Array(Math.max(0, START_COUNTS[type] - (counts[enemy][type] || 0))).fill(type)
    );
  };
  const total = (color) =>
    Object.entries(counts[color]).reduce((sum, [type, n]) => sum + POINTS[type] * n, 0);
  return { captured: { w: capturedBy('w'), b: capturedBy('b') }, lead: total('w') - total('b') };
}
