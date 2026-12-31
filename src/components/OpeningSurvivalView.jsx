import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  CheckCircle2,
  Compass,
  Eye,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Target,
} from 'lucide-react';
import { OPENING_SYSTEMS } from '../data/phase3Data';
import { ChessBoard } from './ChessBoard';
import { FloatingControlPill } from './FloatingControlPill';
import { InspectorSheet } from './InspectorSheet';
import { computeXRayAnalysis, translateMoveFeedback } from '../engine/chessAnalytics';
import { stockfishBridge } from '../engine/stockfishBridge';
import { soundEngine } from '../utils/soundEngine';
import { broadcastEngine } from '../utils/broadcastEngine';

export function OpeningSurvivalView({
  state,
  setState,
  boardTheme,
  xrayEnabled,
  onToggleXray,
  onAwardXp,
  onLogBlunder,
}) {
  const [selectedId, setSelectedId] = useState(OPENING_SYSTEMS[0].id);
  const system = useMemo(
    () => OPENING_SYSTEMS.find((s) => s.id === selectedId) || OPENING_SYSTEMS[0],
    [selectedId]
  );

  const [fen, setFen] = useState(system.startFen);
  const [lastMove, setLastMove] = useState(null);
  const [evalCp, setEvalCp] = useState(0);
  const [thinking, setThinking] = useState(false);
  const [status, setStatus] = useState('playing'); // 'playing' | 'rewinding' | 'survived'
  const [feedback, setFeedback] = useState({
    tone: 'neutral',
    text: system.planSummary,
  });
  const [callout, setCallout] = useState(null);
  const [shakeType, setShakeType] = useState(null);
  const [executedBreaks, setExecutedBreaks] = useState([]);
  const [showOverlayGuides, setShowOverlayGuides] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(false);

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
      setCallout(null);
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
    const onHint = () => setShowOverlayGuides((v) => !v);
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
    if (!showOverlayGuides || status !== 'playing') return { arrows: [], pulses: [] };
    return {
      arrows: [{ from: system.pawnBreak.from, to: system.pawnBreak.to, color: 'cyan' }],
      pulses: system.targetZone.map((sq) => ({ square: sq, color: 'amber' })),
    };
  }, [system, showOverlayGuides, status]);

  const markOpeningSurvived = () => {
    setThinking(false);
    setStatus('survived');
    soundEngine.playVictory();
    setCallout({ id: Date.now(), text: 'Opening Survived', tone: 'cyan' });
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
      setCallout({ id: Date.now(), text: 'AMATEUR TRAP!', tone: 'danger' });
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
      setCallout({ id: Date.now(), text: 'Tactical Slip', tone: 'danger' });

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
      setCallout({ id: Date.now(), text: `${cleanSan} · Key Plan`, tone: 'cyan' });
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

  const masteredList = state.openingStats?.masteredSystems || [];
  const moveProgressPct = Math.min(100, Math.round((Math.min(moveNumber, targetMoveNumber) / targetMoveNumber) * 100));

  const dockItems = [
    {
      id: 'reset',
      label: 'Reset',
      icon: RotateCcw,
      title: 'Reset Opening Drill (R or Cmd/Ctrl+Z)',
      onClick: () => resetSystem(system),
    },
    {
      id: 'guides',
      label: showOverlayGuides ? 'Guides ON' : 'Guides',
      icon: Target,
      active: showOverlayGuides,
      title: 'Toggle Target Square & Pawn Break Overlays (H)',
      onClick: () => setShowOverlayGuides((v) => !v),
    },
    {
      id: 'xray',
      label: xrayEnabled ? 'X-Ray ON' : 'X-Ray',
      icon: Eye,
      active: xrayEnabled,
      title: 'Toggle X-Ray Threats (X)',
      onClick: onToggleXray,
    },
    {
      id: 'inspector',
      label: 'Plans & Targets',
      icon: Compass,
      active: inspectorOpen,
      title: 'Inspect Target Squares, Pawn Breaks & Systems',
      onClick: () => setInspectorOpen(true),
    },
  ];

  return (
    <div className="max-w-[600px] mx-auto flex flex-col gap-3">
      {/* Compact Header + 4-System Segmented Switcher */}
      <div className="matte-card rounded-[24px] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-mono-num">
              <span className="text-[var(--success-text)] font-semibold">OPENING SURVIVAL</span>
              <span className="text-[var(--text-muted)]">·</span>
              <span className="text-[var(--accent-text)] font-semibold">
                Move {Math.min(moveNumber, targetMoveNumber)}/{targetMoveNumber}
              </span>
            </div>
            <h2 className="font-display font-semibold text-lg text-[var(--text-primary)] truncate mt-0.5">
              {system.name} · <span className="text-sm font-normal text-[var(--text-secondary)]">{system.sideLabel}</span>
            </h2>
          </div>

          <div className="text-right font-mono-num text-xs text-[var(--text-secondary)] shrink-0 space-y-0.5">
            <div>
              Break: <strong className="text-[var(--text-primary)]">{system.pawnBreak.label}</strong>
            </div>
            {lastMove?.san && (
              <div className="text-[11px] text-[var(--warning-text)] font-semibold">
                Last: {lastMove.san} ({lastMove.from}→{lastMove.to})
              </div>
            )}
          </div>
        </div>

        {/* 4 Core Systems Segmented Pill */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 matte-inset rounded-[16px] p-1">
          {OPENING_SYSTEMS.map((sys) => {
            const active = sys.id === system.id;
            const isMastered = masteredList.includes(sys.id);
            return (
              <button
                key={sys.id}
                type="button"
                onClick={() => setSelectedId(sys.id)}
                className={`min-h-[44px] px-2.5 rounded-[12px] text-xs font-medium flex items-center justify-center gap-1.5 spring-transition transition-all cursor-pointer ${
                  active
                    ? 'bg-[var(--accent)] text-white shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="truncate">{sys.name.replace(/\s+(Game|System|Defense)$/i, '')}</span>
                {isMastered && (
                  <CheckCircle2
                    className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-white' : 'text-[var(--success-text)]'}`}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Whisper-thin Move 10 Survival Progress Bar */}
        <div className="h-1 rounded-full bg-[var(--surface-elevated)] overflow-hidden">
          <div
            className="h-full bg-[var(--success)] spring-transition transition-all duration-300"
            style={{ width: `${moveProgressPct}%` }}
          />
        </div>
      </div>

      {/* Hero Chessboard */}
      <div className="w-full max-w-[560px] mx-auto">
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
          callout={callout}
          onMoveAttempt={handleMoveAttempt}
        />
      </div>

      {/* Floating Liquid Glass Control Pill */}
      <div className="flex justify-center">
        <FloatingControlPill items={dockItems} />
      </div>

      {/* Concise Feedback Prompt / Trap Punishment */}
      <div
        className={`matte-card rounded-[20px] p-4 text-sm flex items-start gap-2.5 ${
          feedback.tone === 'danger'
            ? 'border-[var(--danger-border)] bg-[var(--danger-tint)]'
            : feedback.tone === 'good'
              ? 'border-[var(--success-border)] bg-[var(--success-tint)]'
              : ''
        }`}
      >
        {feedback.tone === 'danger' ? (
          <ShieldAlert className="w-4 h-4 text-[var(--danger-text)] shrink-0 mt-0.5" />
        ) : (
          <Sparkles className="w-4 h-4 text-[var(--accent-text)] shrink-0 mt-0.5" />
        )}
        <div className="flex-1 space-y-2">
          <p className="text-[var(--text-primary)] leading-snug">{feedback.text}</p>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-[var(--text-muted)] font-mono-num mr-1">Key Plans:</span>
            {system.keyBreakSans.map((san) => {
              const hit = executedBreaks.includes(san);
              return (
                <span
                  key={san}
                  className={`px-2 py-0.5 rounded-full font-mono-num font-medium ${
                    hit
                      ? 'bg-[var(--success-tint)] text-[var(--success-text)]'
                      : 'matte-inset text-[var(--text-secondary)]'
                  }`}
                >
                  {hit ? `✓ ${san}` : san}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      {status === 'survived' && (
        <div className="matte-card rounded-[20px] p-4 border-[var(--success-border)] flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm font-medium text-[var(--text-primary)]">
            Survived through Move 10 cleanly! <span className="text-[var(--success-text)] font-mono-num">+100 XP</span>
          </div>
          <button
            type="button"
            onClick={() => resetSystem(system)}
            className="min-h-[44px] px-4 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-medium text-xs cursor-pointer"
          >
            Drill Again
          </button>
        </div>
      )}

      {/* Slide-Over Opening Lab Inspector Sheet */}
      <InspectorSheet
        isOpen={inspectorOpen}
        onClose={() => setInspectorOpen(false)}
        title="Opening Systems & Targets"
        subtitle="Understand pawn breaks and target squares—never rote book moves."
        badge={`${masteredList.length}/4 Mastered`}
      >
        <div className="grid grid-cols-2 gap-2">
          <div className="matte-card rounded-[14px] p-3">
            <div className="text-[11px] font-mono-num uppercase text-[var(--warning-text)] font-semibold">
              Target Zone
            </div>
            <div className="font-display font-semibold text-sm text-[var(--text-primary)] mt-0.5">
              {system.targetZone.join(' & ').toUpperCase()}
            </div>
          </div>
          <div className="matte-card rounded-[14px] p-3">
            <div className="text-[11px] font-mono-num uppercase text-[var(--accent-text)] font-semibold">
              Key Pawn Break
            </div>
            <div className="font-display font-semibold text-sm text-[var(--text-primary)] mt-0.5">
              {system.pawnBreak.label}
            </div>
          </div>
        </div>

        <div className="space-y-2">
          {OPENING_SYSTEMS.map((sys) => {
            const active = sys.id === system.id;
            const isMastered = masteredList.includes(sys.id);
            return (
              <button
                key={sys.id}
                type="button"
                onClick={() => {
                  setSelectedId(sys.id);
                  setInspectorOpen(false);
                }}
                className={`w-full min-h-[44px] p-3.5 rounded-[14px] border text-left transition-all cursor-pointer ${
                  active
                    ? 'bg-[var(--accent-tint)] border-[var(--accent-border)]'
                    : 'matte-card hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-semibold text-sm text-[var(--text-primary)]">
                    {sys.name}
                  </span>
                  {isMastered && <CheckCircle2 className="w-4 h-4 text-[var(--success-text)] shrink-0" />}
                </div>
                <div className="text-xs font-mono-num text-[var(--text-secondary)] mt-0.5">
                  {sys.sideLabel} · Target {sys.targetSquare}
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-1 leading-snug">
                  {sys.planSummary}
                </p>
              </button>
            );
          })}
        </div>
      </InspectorSheet>
    </div>
  );
}
