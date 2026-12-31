import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { Check, RotateCcw, Route } from 'lucide-react';
import { OPENING_SYSTEMS } from '../data/phase3Data';
import { ChessBoard } from './ChessBoard';
import { Message, PlayShell, ResultPanel } from './PlayShell';
import { PickList, SetupScreen } from './SetupScreen';
import { computeXRayAnalysis, translateMoveFeedback } from '../engine/chessAnalytics';
import { stockfishBridge } from '../engine/stockfishBridge';
import { soundEngine } from '../utils/soundEngine';
import { broadcastEngine } from '../utils/broadcastEngine';

export function OpeningsPicker({ state, onPick }) {
  const mastered = state.openingStats.masteredSystems;
  return (
    <SetupScreen
      title="Openings"
      heading="Choose an opening"
      detail="Reach move 10 with a sound position. Common traps are caught and explained."
    >
      <PickList
        onPick={onPick}
        items={OPENING_SYSTEMS.map((s) => ({
          id: s.id,
          title: s.name,
          detail: `${s.sideLabel}. ${s.planSummary}`,
          done: mastered.includes(s.id) ? 'Done' : null,
        }))}
      />
    </SetupScreen>
  );
}

export function OpeningSurvivalView({
  system,
  setState,
  boardTheme,
  xrayEnabled,
  onAwardXp,
  onLogBlunder,
  onBack,
}) {
  const [fen, setFen] = useState(system.startFen);
  const [lastMove, setLastMove] = useState(null);
  const [evalCp, setEvalCp] = useState(0);
  const [thinking, setThinking] = useState(false);
  const [status, setStatus] = useState('playing'); // 'playing' | 'rewinding' | 'survived'
  const [feedback, setFeedback] = useState({
    tone: 'neutral',
    text: system.planSummary,
  });
  const [shakeType, setShakeType] = useState(null);
  const [executedBreaks, setExecutedBreaks] = useState([]);
  const [showPlan, setShowPlan] = useState(true);

  const mountedRef = useRef(true);
  const sessionRef = useRef(0);
  const timersRef = useRef([]);

  const clearTimers = () => {
    for (const t of timersRef.current) clearTimeout(t);
    timersRef.current = [];
  };

  useEffect(() => {
    mountedRef.current = true;
    stockfishBridge.init();
    return () => {
      mountedRef.current = false;
      clearTimers();
    };
  }, []);

  const resetSystem = useCallback(
    (sys = system) => {
      clearTimers();
      const sid = ++sessionRef.current;
      setFen(sys.startFen);
      setLastMove(null);
      setEvalCp(0);
      setThinking(false);
      setStatus('playing');
      setExecutedBreaks([]);
      setFeedback({ tone: 'neutral', text: sys.planSummary });
      setShakeType(null);

      // Seed real starting evaluation so first-move blunder delta isn't biased to 0
      stockfishBridge
        .analyze(sys.startFen, { depth: 6, movetime: 140, skillLevel: 20, multiPv: 1 })
        .then((res) => {
          if (mountedRef.current && sessionRef.current === sid && res?.evalCp !== undefined) {
            setEvalCp(res.evalCp);
          }
        })
        .catch(() => {});
    },
    [system]
  );

  useEffect(() => {
    resetSystem(system);
  }, [system.id, resetSystem]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onUndoOrReset = () => resetSystem(system);
    const onHint = () => setShowPlan((v) => !v);
    window.addEventListener('protocol:undo', onUndoOrReset);
    window.addEventListener('protocol:reset', onUndoOrReset);
    window.addEventListener('protocol:hint', onHint);
    return () => {
      window.removeEventListener('protocol:undo', onUndoOrReset);
      window.removeEventListener('protocol:reset', onUndoOrReset);
      window.removeEventListener('protocol:hint', onHint);
    };
  }, [resetSystem, system]);

  const chessObj = useMemo(() => new Chess(fen), [fen]);
  const moveNumber = chessObj.moveNumber();
  const targetMoveNumber = 10;
  const xray = useMemo(() => (xrayEnabled ? computeXRayAnalysis(fen) : null), [fen, xrayEnabled]);

  const { arrows, pulses } = useMemo(() => {
    if (!showPlan || status !== 'playing') return { arrows: [], pulses: [] };
    return {
      arrows: [{ from: system.pawnBreak.from, to: system.pawnBreak.to, color: 'cyan' }],
      pulses: system.targetZone.map((sq) => ({ square: sq, color: 'amber' })),
    };
  }, [system, showPlan, status]);

  const markOpeningSurvived = () => {
    setThinking(false);
    setStatus('survived');
    soundEngine.playVictory();
    broadcastEngine.announceBreakthrough(`${system.name} mastered! Solid setup through move ten!`);
    onAwardXp(100);
    setState((prev) => {
      const mastered = prev.openingStats?.masteredSystems || [];
      return {
        ...prev,
        openingStats: {
          ...prev.openingStats,
          masteredSystems: mastered.includes(system.id) ? mastered : [...mastered, system.id],
        },
      };
    });
  };

  const handleMoveAttempt = async ({ from, to, promotion }) => {
    if (status !== 'playing' || thinking) return;

    const chess = new Chess(fen);
    if (chess.turn() !== system.playerColor) return;
    const playerMoveNumberBeforeMove = chess.moveNumber();

    let moveObj;
    try {
      moveObj = chess.move({ from, to, promotion });
    } catch {
      return;
    }
    if (!moveObj) return;

    const sid = sessionRef.current;
    const turnStartedAt = Date.now();
    const cleanSan = moveObj.san.replace(/[+#]/g, '');
    const trap = system.amateurTraps.find(
      (t) => t.san.replace(/[+#]/g, '') === cleanSan
    );

    if (trap) {
      const prevFen = fen;
      setFen(chess.fen());
      setLastMove({ from: moveObj.from, to: moveObj.to });
      setStatus('rewinding');
      soundEngine.playDefeat();
      setShakeType('heavy');
      timersRef.current.push(setTimeout(() => mountedRef.current && sessionRef.current === sid && setShakeType(null), 320));
      broadcastEngine.announceBlunder(trap.reason);
      onLogBlunder('Structure & Prophylaxis');
      setFeedback({ tone: 'danger', text: trap.reason });

      timersRef.current.push(
        setTimeout(() => {
          if (!mountedRef.current || sessionRef.current !== sid) return;
          soundEngine.playRewind();
          setFen(prevFen);
          setLastMove(null);
          setStatus('playing');
        }, 1500)
      );
      return;
    }

    const nextFen = chess.fen();
    const prevFen = fen;
    setFen(nextFen);
    setLastMove({ from: moveObj.from, to: moveObj.to, san: moveObj.san });
    setThinking(true);

    const evalRes = await stockfishBridge.analyze(nextFen, {
      depth: 7,
      movetime: 220,
      skillLevel: 14,
      multiPv: 2,
    });
    if (!mountedRef.current || sessionRef.current !== sid) return;

    const mult = system.playerColor === 'w' ? 1 : -1;
    const pBefore = evalCp * mult;
    const pAfter = (evalRes.evalCp ?? evalCp) * mult;
    const drop = pBefore - pAfter;

    if (drop >= 135) {
      setThinking(false);
      setStatus('rewinding');
      soundEngine.playDefeat();
      setShakeType('heavy');
      timersRef.current.push(setTimeout(() => mountedRef.current && sessionRef.current === sid && setShakeType(null), 320));

      const human = translateMoveFeedback({
        fenBefore: prevFen,
        fenAfter: nextFen,
        move: moveObj,
        playerColor: system.playerColor,
        evalBeforeCp: evalCp,
        evalAfterCp: evalRes.evalCp ?? evalCp,
      });
      broadcastEngine.announceBlunder(human.headline);
      onLogBlunder(human.category || 'Hanging Pieces');
      setFeedback({ tone: 'danger', text: human.headline });

      timersRef.current.push(
        setTimeout(() => {
          if (!mountedRef.current || sessionRef.current !== sid) return;
          soundEngine.playRewind();
          setFen(prevFen);
          setLastMove(null);
          setStatus('playing');
        }, 1450)
      );
      return;
    }

    setEvalCp(evalRes.evalCp ?? evalCp);
    if (chess.isCheck()) {
      soundEngine.playCheck();
      broadcastEngine.announceCheck();
    } else if (moveObj.captured) {
      soundEngine.playCapture();
    } else {
      soundEngine.playMove();
    }

    const isKeyBreak = system.keyBreakSans.includes(cleanSan);
    if (isKeyBreak && !executedBreaks.includes(cleanSan)) {
      setExecutedBreaks((prev) => [...prev, cleanSan]);
      soundEngine.playCombo(executedBreaks.length + 1);
      const msg =
        system.breakMessages[cleanSan] ||
        `Strong ${system.name} plan toward your target squares.`;
      setFeedback({ tone: 'good', text: msg });
      broadcastEngine.announceBreakthrough(msg);
      onAwardXp(20);
    } else if (system.goodPlans.includes(cleanSan)) {
      setFeedback({
        tone: 'good',
        text:
          system.breakMessages[cleanSan] ||
          `${moveObj.san} develops smoothly toward ${system.targetSquare}.`,
      });
      onAwardXp(10);
    } else {
      setFeedback({
        tone: 'good',
        text: `${moveObj.san} holds steady — keep aiming for ${system.pawnBreak.label}.`,
      });
    }

    setState((prev) => ({
      ...prev,
      openingStats: {
        ...prev.openingStats,
        survivalMoves: (prev.openingStats?.survivalMoves || 0) + 1,
      },
    }));

    // Black completes move 10 right on Black's 10th half-move
    if (system.playerColor === 'b' && playerMoveNumberBeforeMove >= targetMoveNumber) {
      markOpeningSurvived();
      return;
    }

    if (evalRes.bestMove && !chess.isGameOver()) {
      const repUci = evalRes.bestMove;
      const repObj = chess.move({
        from: repUci.slice(0, 2),
        to: repUci.slice(2, 4),
        promotion: repUci.length > 4 ? repUci[4] : undefined,
      });
      if (repObj) {
        const afterReplyFen = chess.fen();
        const replyWaitMs = Math.max(620, 840 - (Date.now() - turnStartedAt));
        timersRef.current.push(
          setTimeout(() => {
            if (!mountedRef.current || sessionRef.current !== sid) return;
            setFen(afterReplyFen);
            setLastMove({ from: repObj.from, to: repObj.to, san: repObj.san });
            setEvalCp(evalRes.evalCp ?? evalCp);
            if (repObj.captured) soundEngine.playCapture();
            else soundEngine.playMove();
            setThinking(false);

            // White completes move 10 symmetrically after Black's 10th reply
            if (system.playerColor === 'w' && playerMoveNumberBeforeMove >= targetMoveNumber) {
              markOpeningSurvived();
            }
          }, replyWaitMs)
        );
        return;
      }
    }

    if (playerMoveNumberBeforeMove >= targetMoveNumber) {
      markOpeningSurvived();
      return;
    }

    setThinking(false);
  };

  return (
    <PlayShell
      title={system.name}
      detail={`Move ${Math.min(moveNumber, targetMoveNumber)} of ${targetMoveNumber}`}
      onBack={onBack}
      top={
        <div className="flex items-center gap-4 text-sm" aria-label="Key moves">
          <span className="text-[var(--text-secondary)]">Aim for</span>
          {system.keyBreakSans.map((san) => {
            const played = executedBreaks.includes(san);
            return (
              <span
                key={san}
                className={`flex items-center gap-1 font-medium ${
                  played ? 'text-[var(--success-text)]' : 'text-[var(--text-primary)]'
                }`}
              >
                {played && <Check className="w-4 h-4" aria-label="played" />}
                {san}
              </span>
            );
          })}
        </div>
      }
      board={
        <ChessBoard
          fen={fen}
          orientation={system.playerColor}
          themeId={boardTheme}
          interactive={status === 'playing' && !thinking}
          allowedColor={system.playerColor}
          lastMove={lastMove}
          arrows={arrows}
          pulses={pulses}
          xray={xray}
          xrayEnabled={xrayEnabled}
          shakeType={shakeType}
          onMoveAttempt={handleMoveAttempt}
        />
      }
      message={<Message tone={feedback.tone}>{feedback.text}</Message>}
      actions={[
        { id: 'plan', label: 'Show plan', icon: Route, active: showPlan, onClick: () => setShowPlan((v) => !v) },
        { id: 'reset', label: 'Restart', icon: RotateCcw, onClick: () => resetSystem(system) },
      ]}
      panel={
        status === 'survived' && (
          <ResultPanel
            title="You made it to move 10"
            detail={`${system.name} done. +100 XP`}
            actions={[
              { label: 'More openings', onClick: onBack },
              { label: 'Play again', onClick: () => resetSystem(system) },
            ]}
          />
        )
      }
    />
  );
}
