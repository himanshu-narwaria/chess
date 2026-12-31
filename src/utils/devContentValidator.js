import { Chess, validateFen } from 'chess.js';
import { MISSIONS } from '../data/campaignData.js';
import { MASTER_PLANS, OPENING_SYSTEMS } from '../data/phase3Data.js';

const SQUARE_RE = /^[a-h][1-8]$/;

function isValidSquare(sq) {
  return typeof sq === 'string' && SQUARE_RE.test(sq);
}

/**
 * Validates every Campaign mission FEN + full solution/reply chain,
 * every Opening Survival drill, and every Master Plan turning point via chess.js.
 */
export function validateAllChessContent() {
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const errors = [];

  // 1. Validate all Campaign Missions (30 missions across 5 Tiers)
  for (const m of MISSIONS) {
    const v = validateFen(m.fen);
    if (!v.ok) {
      errors.push(`[Mission ${m.id}] Invalid FEN: ${v.error}`);
      continue;
    }

    const chess = new Chess(m.fen);
    if (chess.turn() !== m.playerColor) {
      errors.push(`[Mission ${m.id}] Turn (${chess.turn()}) != playerColor (${m.playerColor})`);
      continue;
    }

    if (!Array.isArray(m.solution) || m.solution.length === 0) {
      errors.push(`[Mission ${m.id}] Missing solution steps`);
      continue;
    }

    for (let i = 0; i < m.solution.length; i++) {
      const step = m.solution[i];
      if (!isValidSquare(step.from) || !isValidSquare(step.to)) {
        errors.push(`[Mission ${m.id}] Step ${i + 1} invalid squares ${step.from}->${step.to}`);
        break;
      }

      let mv;
      try {
        mv = chess.move({
          from: step.from,
          to: step.to,
          promotion: step.promotion,
        });
      } catch (err) {
        errors.push(`[Mission ${m.id}] Step ${i + 1} illegal move (${step.move}): ${err.message}`);
        break;
      }

      const expectedClean = String(step.move || '').replace(/[+#]/g, '');
      const actualClean = mv.san.replace(/[+#]/g, '');
      if (expectedClean && expectedClean !== actualClean) {
        errors.push(`[Mission ${m.id}] Step ${i + 1} SAN mismatch: expected ${step.move}, got ${mv.san}`);
      }

      if (step.reply) {
        try {
          chess.move(step.reply);
        } catch (err) {
          errors.push(`[Mission ${m.id}] Step ${i + 1} illegal reply (${step.reply}): ${err.message}`);
          break;
        }
      }
    }

    for (const sq of m.hints?.nudge?.squares || []) {
      if (!isValidSquare(sq)) errors.push(`[Mission ${m.id}] Invalid nudge square: ${sq}`);
    }
    if (m.hints?.reveal?.arrow) {
      const { from, to } = m.hints.reveal.arrow;
      if (!isValidSquare(from) || !isValidSquare(to)) {
        errors.push(`[Mission ${m.id}] Invalid reveal arrow: ${from}->${to}`);
      }
    }
  }

  // 2. Validate all Opening Survival Systems (4 Core Systems)
  for (const sys of OPENING_SYSTEMS) {
    const v = validateFen(sys.startFen);
    if (!v.ok) {
      errors.push(`[Opening ${sys.id}] Invalid startFen: ${v.error}`);
      continue;
    }

    const chess = new Chess(sys.startFen);
    if (chess.turn() !== sys.playerColor) {
      errors.push(`[Opening ${sys.id}] Turn (${chess.turn()}) != playerColor (${sys.playerColor})`);
    }

    if (!isValidSquare(sys.pawnBreak?.from) || !isValidSquare(sys.pawnBreak?.to)) {
      errors.push(`[Opening ${sys.id}] Invalid pawnBreak squares`);
    } else {
      const piece = chess.get(sys.pawnBreak.from);
      if (!piece || piece.type !== 'p' || piece.color !== sys.playerColor) {
        errors.push(`[Opening ${sys.id}] Expected ${sys.playerColor} pawn on ${sys.pawnBreak.from}`);
      }
    }

    for (const sq of sys.targetZone || []) {
      if (!isValidSquare(sq)) errors.push(`[Opening ${sys.id}] Invalid targetZone square: ${sq}`);
    }

    const startLegal = new Set(chess.moves());
    const legalPlansAtStart = (sys.goodPlans || []).filter((san) => startLegal.has(san));
    if (legalPlansAtStart.length === 0) {
      errors.push(`[Opening ${sys.id}] No goodPlans move is legal at startFen`);
    }

    const legalTrapsAtStart = (sys.amateurTraps || []).filter((t) => startLegal.has(t.san));
    if (legalTrapsAtStart.length === 0) {
      errors.push(`[Opening ${sys.id}] No amateurTraps move is legal at startFen`);
    }
  }

  // 3. Validate all Classic Master Plan Games (3 Historic Turning Points)
  for (const game of MASTER_PLANS) {
    const v = validateFen(game.fen);
    if (!v.ok) {
      errors.push(`[MasterPlan ${game.id}] Invalid FEN: ${v.error}`);
      continue;
    }

    const cCheck = new Chess(game.fen);
    if (cCheck.turn() !== game.playerColor) {
      errors.push(`[MasterPlan ${game.id}] Turn (${cCheck.turn()}) != playerColor (${game.playerColor})`);
    }

    try {
      const cGm = new Chess(game.fen);
      const gmRes = cGm.move({
        from: game.gmMove.from,
        to: game.gmMove.to,
        promotion: game.gmMove.promotion || 'q',
      });
      if (gmRes.san !== game.gmMove.san) {
        errors.push(`[MasterPlan ${game.id}] GM SAN mismatch: expected ${game.gmMove.san}, got ${gmRes.san}`);
      }
    } catch (err) {
      errors.push(`[MasterPlan ${game.id}] Illegal GM move: ${err.message}`);
    }

    try {
      const cAm = new Chess(game.fen);
      const amRes = cAm.move({
        from: game.amateurMove.from,
        to: game.amateurMove.to,
        promotion: game.amateurMove.promotion || 'q',
      });
      if (amRes.san !== game.amateurMove.san) {
        errors.push(`[MasterPlan ${game.id}] Amateur SAN mismatch: expected ${game.amateurMove.san}, got ${amRes.san}`);
      }
    } catch (err) {
      errors.push(`[MasterPlan ${game.id}] Illegal Amateur move: ${err.message}`);
    }

    if (!game.reasoningOptions?.some((o) => o.correct === true)) {
      errors.push(`[MasterPlan ${game.id}] No correct reasoning option configured`);
    }
  }

  const elapsedMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt);
  const summary = {
    ok: errors.length === 0,
    missionsCount: MISSIONS.length,
    openingsCount: OPENING_SYSTEMS.length,
    masterPlansCount: MASTER_PLANS.length,
    elapsedMs,
    errors,
  };

  if (typeof console !== 'undefined') {
    if (summary.ok) {
      console.info(
        `[CHECKMATE PROTOCOL] chess.js validation passed: ${summary.missionsCount} missions, ${summary.openingsCount} openings, ${summary.masterPlansCount} classic plans (${elapsedMs}ms)`
      );
    } else {
      console.error('[CHECKMATE PROTOCOL] chess.js validation errors:', errors);
    }
  }

  return summary;
}
