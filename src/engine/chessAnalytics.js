import { Chess } from 'chess.js';

export const PIECE_VALUES = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function sqToCoords(sq) {
  const file = FILES.indexOf(sq[0]);
  const rank = parseInt(sq[1], 10) - 1; // 0..7 from rank 1 to 8
  return { file, rank };
}

function coordsToSq(file, rank) {
  if (file < 0 || file > 7 || rank < 0 || rank > 7) return null;
  return `${FILES[file]}${rank + 1}`;
}

/**
 * Computes live X-Ray Threat Vision overlays directly from a chess.js position:
 * - undefended: hanging or under-defended pieces
 * - pinLasers: true sliding-piece pin/skewer rays (absolute & relative)
 * - outposts: strong outpost squares unattackable by enemy pawns
 * - pawnTension: clashing enemy pawn pairs
 * - kingDanger: enemy-attacked squares inside each King's 3x3 shelter
 */
export function computeXRayAnalysis(fen) {
  const chess = new Chess(fen);
  const board = chess.board();

  const undefended = []; // { square, color, type, attackers, defenders, severity }
  const pinLasers = []; // { from, through, to, attackerColor, kind: 'absolute'|'relative' }
  const outposts = []; // { square, forColor }
  const weakSquares = []; // { square, sideWeakened: 'w'|'b', intensity: 1|2 }
  const pawnTension = []; // { from, to }
  const kingDanger = []; // { square, kingColor }

  // 1. Undefended & Under-defended pieces + Pawn Tension
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const piece = board[r][f];
      if (!piece) continue;
      const sq = coordsToSq(f, 7 - r);
      const opp = piece.color === 'w' ? 'b' : 'w';
      const attackers = chess.attackers(sq, opp);
      const defenders = chess.attackers(sq, piece.color);

      if (piece.type !== 'k') {
        const minAttackerVal = attackers.reduce((min, atkSq) => {
          const p = chess.get(atkSq);
          return p ? Math.min(min, PIECE_VALUES[p.type]) : min;
        }, Infinity);

        if (attackers.length > 0 && defenders.length === 0) {
          undefended.push({
            square: sq,
            color: piece.color,
            type: piece.type,
            attackers: attackers.length,
            defenders: 0,
            severity: 'critical',
          });
        } else if (attackers.length > defenders.length) {
          undefended.push({
            square: sq,
            color: piece.color,
            type: piece.type,
            attackers: attackers.length,
            defenders: defenders.length,
            severity: 'high',
          });
        } else if (attackers.length > 0 && minAttackerVal < PIECE_VALUES[piece.type]) {
          undefended.push({
            square: sq,
            color: piece.color,
            type: piece.type,
            attackers: attackers.length,
            defenders: defenders.length,
            severity: 'high',
          });
        } else if (piece.type !== 'p' && defenders.length === 0) {
          // Loose / unprotected piece even if not currently attacked
          undefended.push({
            square: sq,
            color: piece.color,
            type: piece.type,
            attackers: 0,
            defenders: 0,
            severity: 'loose',
          });
        }
      }

      // Pawn tension (White pawns attacking Black pawns)
      if (piece.type === 'p' && piece.color === 'w') {
        const { file, rank } = sqToCoords(sq);
        for (const df of [-1, 1]) {
          const targetSq = coordsToSq(file + df, rank + 1);
          if (!targetSq) continue;
          const targetPiece = chess.get(targetSq);
          if (targetPiece && targetPiece.color === 'b' && targetPiece.type === 'p') {
            pawnTension.push({ from: sq, to: targetSq });
          }
        }
      }
    }
  }

  // 2. Pin & Skewer Laser Rays from sliding pieces (B, R, Q)
  const diagDirs = [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];
  const orthoDirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const piece = board[r][f];
      if (!piece || !['b', 'r', 'q'].includes(piece.type)) continue;
      const fromSq = coordsToSq(f, 7 - r);
      const { file, rank } = sqToCoords(fromSq);
      const opp = piece.color === 'w' ? 'b' : 'w';
      const dirs =
        piece.type === 'b'
          ? diagDirs
          : piece.type === 'r'
            ? orthoDirs
            : [...diagDirs, ...orthoDirs];

      for (const [df, dr] of dirs) {
        let cf = file + df;
        let cr = rank + dr;
        let firstHit = null;

        while (cf >= 0 && cf <= 7 && cr >= 0 && cr <= 7) {
          const curSq = coordsToSq(cf, cr);
          const curPiece = chess.get(curSq);
          if (curPiece) {
            if (!firstHit) {
              if (curPiece.color === opp) {
                firstHit = { sq: curSq, piece: curPiece };
              } else {
                break; // Blocked by own piece
              }
            } else {
              // Second piece along the ray
              if (curPiece.color === opp) {
                const firstVal = PIECE_VALUES[firstHit.piece.type];
                const secondVal = PIECE_VALUES[curPiece.type];
                if (curPiece.type === 'k') {
                  pinLasers.push({
                    from: fromSq,
                    through: firstHit.sq,
                    to: curSq,
                    attackerColor: piece.color,
                    kind: 'absolute',
                  });
                } else if (secondVal > firstVal && firstHit.piece.type !== 'k') {
                  pinLasers.push({
                    from: fromSq,
                    through: firstHit.sq,
                    to: curSq,
                    attackerColor: piece.color,
                    kind: 'relative',
                  });
                } else if (firstVal > secondVal && firstHit.piece.type === 'k') {
                  pinLasers.push({
                    from: fromSq,
                    through: firstHit.sq,
                    to: curSq,
                    attackerColor: piece.color,
                    kind: 'skewer',
                  });
                }
              }
              break;
            }
          }
          cf += df;
          cr += dr;
        }
      }
    }
  }

  // 3. Outposts (central files c-f, ranks 4-6 for White / 3-5 for Black, cannot be attacked by enemy pawns)
  const checkNoEnemyPawnCanAttack = (file, rank, forColor) => {
    const oppColor = forColor === 'w' ? 'b' : 'w';
    for (const adjFile of [file - 1, file + 1]) {
      if (adjFile < 0 || adjFile > 7) continue;
      if (forColor === 'w') {
        for (let r = rank + 1; r <= 6; r++) {
          const sq = coordsToSq(adjFile, r);
          const p = chess.get(sq);
          if (p && p.color === oppColor && p.type === 'p') return false;
        }
      } else {
        for (let r = rank - 1; r >= 1; r--) {
          const sq = coordsToSq(adjFile, r);
          const p = chess.get(sq);
          if (p && p.color === oppColor && p.type === 'p') return false;
        }
      }
    }
    return true;
  };

  for (let f = 2; f <= 5; f++) {
    // White outposts on ranks 5-6 (0-indexed 4-5)
    for (const r of [4, 5]) {
      const sq = coordsToSq(f, r);
      const occupant = chess.get(sq);
      const defendedByWhitePawn =
        (f > 0 && chess.get(coordsToSq(f - 1, r - 1))?.type === 'p' && chess.get(coordsToSq(f - 1, r - 1))?.color === 'w') ||
        (f < 7 && chess.get(coordsToSq(f + 1, r - 1))?.type === 'p' && chess.get(coordsToSq(f + 1, r - 1))?.color === 'w');
      if (
        defendedByWhitePawn &&
        checkNoEnemyPawnCanAttack(f, r, 'w') &&
        (!occupant || (occupant.color === 'w' && ['n', 'b'].includes(occupant.type)))
      ) {
        outposts.push({ square: sq, forColor: 'w', occupied: Boolean(occupant) });
      }
    }
    // Black outposts on ranks 3-4 (0-indexed 2-3)
    for (const r of [2, 3]) {
      const sq = coordsToSq(f, r);
      const occupant = chess.get(sq);
      const defendedByBlackPawn =
        (f > 0 && chess.get(coordsToSq(f - 1, r + 1))?.type === 'p' && chess.get(coordsToSq(f - 1, r + 1))?.color === 'b') ||
        (f < 7 && chess.get(coordsToSq(f + 1, r + 1))?.type === 'p' && chess.get(coordsToSq(f + 1, r + 1))?.color === 'b');
      if (
        defendedByBlackPawn &&
        checkNoEnemyPawnCanAttack(f, r, 'b') &&
        (!occupant || (occupant.color === 'b' && ['n', 'b'].includes(occupant.type)))
      ) {
        outposts.push({ square: sq, forColor: 'b', occupied: Boolean(occupant) });
      }
    }
  }

  // 4. King Shelter Danger Zones
  for (const kColor of ['w', 'b']) {
    const kSquares = chess.findPiece({ type: 'k', color: kColor });
    if (!kSquares.length) continue;
    const { file, rank } = sqToCoords(kSquares[0]);
    const opp = kColor === 'w' ? 'b' : 'w';
    for (let df = -1; df <= 1; df++) {
      for (let dr = -1; dr <= 1; dr++) {
        if (df === 0 && dr === 0) continue;
        const sq = coordsToSq(file + df, rank + dr);
        if (sq && chess.isAttacked(sq, opp)) {
          kingDanger.push({ square: sq, kingColor: kColor });
        }
      }
    }
  }

  // 5. Weak Square Heatmap (holes in c..f files on ranks 3-4 for White / 5-6 for Black unguardable by friendly pawns & eyed by enemy)
  const canFriendlyPawnEverGuard = (file, rank, side) => {
    for (const adj of [file - 1, file + 1]) {
      if (adj < 0 || adj > 7) continue;
      if (side === 'w') {
        for (let r = 1; r < rank; r++) {
          const p = chess.get(coordsToSq(adj, r));
          if (p && p.color === 'w' && p.type === 'p') return true;
        }
      } else {
        for (let r = 6; r > rank; r--) {
          const p = chess.get(coordsToSq(adj, r));
          if (p && p.color === 'b' && p.type === 'p') return true;
        }
      }
    }
    return false;
  };

  for (let f = 2; f <= 6; f++) {
    for (const r of [2, 3]) {
      const sq = coordsToSq(f, r);
      const occupant = chess.get(sq);
      const bAtk = chess.attackers(sq, 'b').length;
      if (
        (!occupant || occupant.type !== 'p') &&
        !canFriendlyPawnEverGuard(f, r, 'w') &&
        (bAtk > 0 || f === 2 || f === 3 || f === 5 || f === 6)
      ) {
        weakSquares.push({ square: sq, sideWeakened: 'w', intensity: bAtk >= 1 ? 2 : 1 });
      }
    }
    for (const r of [4, 5]) {
      const sq = coordsToSq(f, r);
      const occupant = chess.get(sq);
      const wAtk = chess.attackers(sq, 'w').length;
      if (
        (!occupant || occupant.type !== 'p') &&
        !canFriendlyPawnEverGuard(f, r, 'b') &&
        (wAtk > 0 || f === 2 || f === 3 || f === 5 || f === 6)
      ) {
        weakSquares.push({ square: sq, sideWeakened: 'b', intensity: wAtk >= 1 ? 2 : 1 });
      }
    }
  }

  return {
    undefended,
    pinLasers,
    outposts,
    weakSquares,
    pawnTension,
    kingDanger,
  };
}

/**
 * Translates raw chess engine evaluations & move consequences into vivid human English
 * (Anti-Boredom Law: never just "+2.3" or "14. g4??").
 */
export function translateMoveFeedback({
  fenBefore,
  fenAfter,
  move,
  playerColor,
  evalBeforeCp,
  evalAfterCp,
}) {
  const before = new Chess(fenBefore);
  const after = new Chess(fenAfter);

  // Convert evals into player's perspective
  const mult = playerColor === 'w' ? 1 : -1;
  const pBefore = (evalBeforeCp ?? 0) * mult;
  const pAfter = (evalAfterCp ?? 0) * mult;
  const delta = pAfter - pBefore;

  // Check immediate tactical consequences on board
  const opp = playerColor === 'w' ? 'b' : 'w';
  const movedSq = move.to;
  const oppAttackers = after.attackers(movedSq, opp);
  const ownDefenders = after.attackers(movedSq, playerColor);
  const movedVal = PIECE_VALUES[move.piece] || 100;

  // Did player weaken their King shelter?
  const kingSq = after.findPiece({ type: 'k', color: playerColor })[0];
  let openedKingHighway = false;
  if (kingSq && move.piece === 'p') {
    const kCoords = sqToCoords(kingSq);
    const mCoords = sqToCoords(move.from);
    if (Math.abs(kCoords.file - mCoords.file) <= 1 && Math.abs(kCoords.rank - mCoords.rank) <= 2) {
      openedKingHighway = true;
    }
  }

  // Did player leave another valuable piece hanging?
  const xrayAfter = computeXRayAnalysis(fenAfter);
  const criticalHanging = xrayAfter.undefended.find(
    (u) => u.color === playerColor && u.severity === 'critical' && PIECE_VALUES[u.type] >= 300
  );

  // Classify blunder / insight
  if (after.isCheckmate()) {
    return {
      tone: 'brilliant',
      headline: 'CHECKMATE! Total tactical domination.',
      category: null,
    };
  }

  if (delta <= -220) {
    if (openedKingHighway) {
      return {
        tone: 'blunder',
        headline: 'You just opened a highway straight to your own King.',
        category: 'Ignored King Safety',
      };
    }
    if (criticalHanging) {
      const pieceName = { n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', p: 'Pawn' }[criticalHanging.type];
      return {
        tone: 'blunder',
        headline: `Your ${pieceName} on ${criticalHanging.square} just lost all protection — it's free to grab!`,
        category: 'Hanging Pieces',
      };
    }
    if (oppAttackers.length > ownDefenders.length && movedVal >= 300) {
      return {
        tone: 'blunder',
        headline: `That square is a firing squad — your piece steps straight into enemy crossfire.`,
        category: 'Hanging Pieces',
      };
    }
    if (xrayAfter.pinLasers.some((l) => l.attackerColor === opp)) {
      return {
        tone: 'blunder',
        headline: 'You walked straight into a lethal pin — that piece is now frozen!',
        category: 'Missed Forks & Tactics',
      };
    }
    return {
      tone: 'blunder',
      headline: 'Big tactical slip — your opponent now has a crushing counter-shot.',
      category: 'Structure & Prophylaxis',
    };
  }

  if (delta <= -100) {
    if (openedKingHighway) {
      return {
        tone: 'inaccuracy',
        headline: 'Careful — pushing pawns near your King creates dark-square holes.',
        category: 'Ignored King Safety',
      };
    }
    return {
      tone: 'inaccuracy',
      headline: 'A bit passive — you had a sharper way to seize space or pressure.',
      category: 'Passive Pieces & Outposts',
    };
  }

  // Positive strategic observations
  if (after.isCheck()) {
    return {
      tone: 'great',
      headline: 'Forcing check! You keep the initiative and deny them breathing room.',
      category: null,
    };
  }

  if (move.piece === 'n' && xrayAfter.outposts.some((o) => o.square === move.to && o.forColor === playerColor)) {
    return {
      tone: 'brilliant',
      headline: `Monster Outpost on ${move.to}! No enemy pawn can ever kick that Knight.`,
      category: null,
    };
  }

  if (move.piece === 'r' && ((playerColor === 'w' && move.to[1] === '7') || (playerColor === 'b' && move.to[1] === '2'))) {
    return {
      tone: 'great',
      headline: 'Rook on the 7th! You just trapped their pawns and boxed in their King.',
      category: null,
    };
  }

  if (move.isKingsideCastle() || move.isQueensideCastle()) {
    return {
      tone: 'good',
      headline: 'King tucked safely away — and your Rook is ready to join the battle.',
      category: null,
    };
  }

  if (delta >= 140) {
    return {
      tone: 'brilliant',
      headline: 'Sharp strike! You just punished their loose setup and seized control.',
      category: null,
    };
  }

  if (pAfter > 160) {
    return {
      tone: 'good',
      headline: 'Commanding edge — keep your pieces coordinated and watch for back-rank tactics.',
      category: null,
    };
  }

  if (pAfter < -160) {
    return {
      tone: 'warning',
      headline: 'Under pressure — look for active counterplay or neutralize their strongest piece.',
      category: null,
    };
  }

  // Check if before had an unplayed tactic or if position is balanced
  const pieceCount = after.board().flat().filter(Boolean).length;
  if (pieceCount <= 10) {
    return {
      tone: 'neutral',
      headline: 'Endgame grind — push your King toward the center and activate your Rook!',
      category: null,
    };
  }

  if (before.moveNumber() <= 8) {
    return {
      tone: 'neutral',
      headline: 'Stay on the Opening Compass: fight for the center, develop fast, castle early.',
      category: null,
    };
  }

  return {
    tone: 'neutral',
    headline: 'Balanced fight — ask yourself: "What is my opponent threatening next?"',
    category: null,
  };
}

export function formatHumanEval(evalCp, mateIn, playerColor = 'w') {
  if (mateIn !== null && mateIn !== undefined) {
    const pMate = playerColor === 'w' ? mateIn : -mateIn;
    if (pMate > 0) return `Forced Mate in ${Math.abs(pMate)}`;
    return `Opponent has Mate in ${Math.abs(pMate)}`;
  }
  const pCp = (evalCp ?? 0) * (playerColor === 'w' ? 1 : -1);
  if (pCp >= 450) return 'Winning Advantage';
  if (pCp >= 180) return 'Clear Edge';
  if (pCp >= 65) return 'Slight Initiative';
  if (pCp > -65) return 'Dead Even';
  if (pCp > -180) return 'Slight Pressure Against You';
  if (pCp > -450) return 'Tough Defense';
  return 'Critical Danger';
}

/**
 * Generates a punchy 1-sentence human explanation of what the opponent hoped
 * the player would miss during a PGN Autopsy blunder.
 */
export function explainOpponentHope({ fenBefore, playedMove, bestSan, bestUci, blunderColor }) {
  const before = new Chess(fenBefore);
  const afterPlayed = new Chess(fenBefore);
  let playedObj = null;
  try {
    playedObj = afterPlayed.move(playedMove);
  } catch {
    // ignore
  }
  const opp = blunderColor === 'w' ? 'b' : 'w';
  const xrayAfter = computeXRayAnalysis(afterPlayed.fen());

  if (afterPlayed.isCheckmate() || (bestUci && bestUci.length >= 4 && before.get(bestUci.slice(2, 4)))) {
    const targetSq = bestUci.slice(2, 4);
    const targetP = before.get(targetSq);
    if (targetP) {
      const pName = { p: 'pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' }[targetP.type];
      return `Your opponent hoped you'd miss ${bestSan}—leaving their ${pName} on ${targetSq} unpunished!`;
    }
  }

  const hangingOwn = xrayAfter.undefended.find(
    (u) => u.color === blunderColor && u.severity === 'critical' && PIECE_VALUES[u.type] >= 300
  );
  if (hangingOwn) {
    const pName = { n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen' }[hangingOwn.type];
    return `Your opponent hoped you'd overlook your undefended ${pName} on ${hangingOwn.square} instead of playing ${bestSan}.`;
  }

  if (xrayAfter.pinLasers.some((l) => l.attackerColor === opp)) {
    return `Your opponent was baiting you into a pin ray—${bestSan} sidesteps the trap cleanly.`;
  }

  if (playedObj && playedObj.piece === 'p') {
    const kingSq = afterPlayed.findPiece({ type: 'k', color: blunderColor })[0];
    if (kingSq) {
      const kc = sqToCoords(kingSq);
      const pc = sqToCoords(playedObj.from);
      if (Math.abs(kc.file - pc.file) <= 1 && Math.abs(kc.rank - pc.rank) <= 2) {
        return `Pushing ${playedObj.san} opened a highway straight to your own King—your opponent hoped to crash through instead of facing ${bestSan}.`;
      }
    }
  }

  return `Your opponent hoped you'd miss the sharper resource ${bestSan}, letting them seize the initiative.`;
}
