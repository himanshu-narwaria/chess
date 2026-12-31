import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  Compass,
  Crosshair,
  Eye,
  Lightbulb,
  Lock,
  PenTool,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Star,
  Swords,
  Unlock,
} from 'lucide-react';
import { MISSIONS, WORLDS } from '../data/campaignData';
import { ChessBoard } from './ChessBoard';
import { FloatingControlPill } from './FloatingControlPill';
import { InspectorSheet } from './InspectorSheet';
import { VictoryOverlay } from './VictoryOverlay';
import { computeXRayAnalysis, translateMoveFeedback } from '../engine/chessAnalytics';
import { stockfishBridge } from '../engine/stockfishBridge';
import { soundEngine } from '../utils/soundEngine';
import { broadcastEngine } from '../utils/broadcastEngine';

export function CampaignView({
  state,
  setState,
  xrayEnabled,
  onToggleXray,
  boardTheme,
  onAwardXp,
  onLogBlunder,
  onIncrementQuest,
  onSelectMissionExternal,
}) {
  const activeMission = useMemo(
    () => MISSIONS.find((m) => m.id === state.activeMissionId) || MISSIONS[0],
    [state.activeMissionId]
  );

  const [fen, setFen] = useState(activeMission.fen);
  const [stepIndex, setStepIndex] = useState(0);
  const [lastMove, setLastMove] = useState(null);
  const [orientation, setOrientation] = useState(activeMission.playerColor);
  const [hintLevel, setHintLevel] = useState(0); // 0, 1 (Nudge), 2 (Question), 3 (Reveal)
  const [usedReveal, setUsedReveal] = useState(false);
  const [mistakesInMission, setMistakesInMission] = useState(0);
  const [status, setStatus] = useState('playing'); // 'playing' | 'rewinding' | 'solved'
  const [feedback, setFeedback] = useState(null); // { tone, text }
  const [callout, setCallout] = useState(null);
  const [shakeType, setShakeType] = useState(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [selectedWorldFilter, setSelectedWorldFilter] = useState(activeMission.worldId);
  const [refutationArrow, setRefutationArrow] = useState(null);
  const [sniperMode, setSniperMode] = useState(false);
  const [drawMode, setDrawMode] = useState(false);
  const [sniperLocked, setSniperLocked] = useState(false);
  const [lockedArrow, setLockedArrow] = useState(null);
  const [mistakeTags, setMistakeTags] = useState([]);
  const [lastEarnedXp, setLastEarnedXp] = useState(0);

  const startTimeRef = useRef(Date.now());
  const timersRef = useRef([]);
  const sessionRef = useRef(0);

  const clearTimers = () => {
    for (const t of timersRef.current) clearTimeout(t);
    timersRef.current = [];
  };

  // Reset board whenever active mission changes
  useEffect(() => {
    clearTimers();
    sessionRef.current += 1;
    setFen(activeMission.fen);
    setStepIndex(0);
    setLastMove(null);
    setOrientation(activeMission.playerColor);
    setHintLevel(0);
    setUsedReveal(false);
    setMistakesInMission(0);
    setStatus('playing');
    setFeedback(null);
    setCallout(null);
    setShakeType(null);
    setRefutationArrow(null);
    setSniperLocked(false);
    setLockedArrow(null);
    setDrawMode(false);
    setMistakeTags([]);
    setLastEarnedXp(0);
    setSelectedWorldFilter(activeMission.worldId);
    startTimeRef.current = Date.now();
    return clearTimers;
  }, [activeMission]);

  const xray = useMemo(() => (xrayEnabled ? computeXRayAnalysis(fen) : null), [fen, xrayEnabled]);

  const triggerShake = (type) => {
    setShakeType(type);
    const t = setTimeout(() => setShakeType(null), 320);
    timersRef.current.push(t);
  };

  const triggerCallout = (text, tone = 'cyan') => {
    setCallout({ id: Date.now() + Math.random(), text, tone });
  };

  const { arrows, pulses } = useMemo(() => {
    const a = [];
    const p = [];

    if (status === 'playing' && stepIndex === 0 && hintLevel === 0) {
      for (const arrow of activeMission.introOverlays?.arrows || []) a.push(arrow);
      for (const pulse of activeMission.introOverlays?.pulses || []) p.push(pulse);
    }

    if (hintLevel >= 1 && activeMission.hints?.nudge?.squares) {
      for (const sq of activeMission.hints.nudge.squares) {
        p.push({ square: sq, color: 'cyan' });
      }
    }

    if (hintLevel >= 3 && activeMission.hints?.reveal?.arrow) {
      a.push({ ...activeMission.hints.reveal.arrow, color: 'emerald' });
    }

    if (refutationArrow) {
      a.push(refutationArrow);
    }

    return { arrows: a, pulses: p };
  }, [activeMission, status, stepIndex, hintLevel, refutationArrow]);

  const isWorldUnlocked = (world) => {
    if (state.coachUnlockAll) return true;
    if (state.xp >= world.unlockXp) return true;
    if (world.id > 1) {
      const prevBoss = MISSIONS.find((m) => m.worldId === world.id - 1 && m.isBoss);
      if (prevBoss && state.starsByMission[prevBoss.id]) return true;
    }
    return world.id === 1;
  };

  const handleArrowDrawn = ({ from, to }) => {
    if (!sniperMode || status !== 'playing' || sniperLocked) return;
    const expected = activeMission.solution[stepIndex];
    if (!expected) return;

    if (from === expected.from && to === expected.to) {
      soundEngine.playLockOn();
      setSniperLocked(true);
      setDrawMode(false);
      setLockedArrow({ from, to, color: 'emerald' });
      triggerCallout('Target Locked · +25 XP', 'cyan');
      onAwardXp(25);
      setFeedback({
        tone: 'good',
        text: 'Mind’s Eye locked onto the winning strike. Play the move now.',
      });
    } else {
      soundEngine.playTick();
      setFeedback({
        tone: 'danger',
        text: `Arrow ${from}→${to} missed the winning threat—re-visualize and redraw.`,
      });
    }
  };

  const finishMission = (mistakes, revealed) => {
    setStatus('solved');
    const elapsedSec = (Date.now() - startTimeRef.current) / 1000;
    let stars = 3;
    if (revealed || mistakes >= 2) stars = 1;
    else if (mistakes === 1 || elapsedSec > 45) stars = 2;

    const newStreak = (state.streak || 0) + 1;
    const multiplier = Math.min(3, 1 + Math.floor(newStreak / 2) * 0.5);
    const baseXp = activeMission.isBoss ? 120 : 50 + activeMission.worldId * 15;
    const earnedXp = Math.round(baseXp * multiplier * (stars === 3 ? 1.2 : 1));
    setLastEarnedXp(earnedXp);

    soundEngine.playCombo(newStreak);
    const tWin = setTimeout(() => soundEngine.playVictory(), 220);
    timersRef.current.push(tWin);
    triggerCallout(activeMission.isBoss ? 'Boss Defeated' : 'Mission Complete', 'cyan');

    setState((prev) => ({
      ...prev,
      streak: newStreak,
      bestStreak: Math.max(prev.bestStreak || 0, newStreak),
      starsByMission: {
        ...prev.starsByMission,
        [activeMission.id]: Math.max(prev.starsByMission[activeMission.id] || 0, stars),
      },
    }));

    onAwardXp(earnedXp);
    if (!revealed) onIncrementQuest('cleanSolves');
    if (xrayEnabled) onIncrementQuest('xraySolves');
  };

  const handleMoveAttempt = async ({ from, to, promotion }) => {
    if (status !== 'playing') return;

    if (sniperMode && !sniperLocked) {
      soundEngine.playTick();
      setFeedback({
        tone: 'danger',
        text: 'Mind’s Eye active: draw your candidate threat arrow before moving.',
      });
      return;
    }

    const chess = new Chess(fen);
    const expected = activeMission.solution[stepIndex];
    if (!expected) return;

    let moveObj;
    try {
      moveObj = chess.move({ from, to, promotion });
    } catch {
      return;
    }
    if (!moveObj) return;

    const sid = sessionRef.current;
    const playedUci = `${moveObj.from}${moveObj.to}${moveObj.promotion || ''}`;
    const expectedUci = `${expected.from}${expected.to}${expected.promotion || ''}`;
    const matchesPrimary =
      moveObj.san.replace(/[+#]/g, '') === expected.move.replace(/[+#]/g, '') ||
      playedUci === expectedUci;
    const isAltMate = chess.isCheckmate();
    const isCorrect = matchesPrimary || isAltMate;

    if (isCorrect) {
      const nextFen = chess.fen();
      setFen(nextFen);
      setLastMove({ from: moveObj.from, to: moveObj.to });
      setRefutationArrow(null);
      setLockedArrow(null);
      setSniperLocked(false);

      if (isAltMate) {
        soundEngine.playCheck();
        triggerShake('heavy');
        broadcastEngine.announceBreakthrough('Checkmate delivered! Absolute precision!');
        triggerCallout('Checkmate!', 'cyan');
        setFeedback({ tone: 'good', text: `${moveObj.san} delivers forced checkmate!` });
        finishMission(mistakesInMission, usedReveal);
        return;
      }

      if (chess.isCheck()) {
        soundEngine.playCheck();
        triggerShake('light');
        broadcastEngine.announceCheck();
      } else if (moveObj.captured) {
        soundEngine.playCapture();
        triggerShake('light');
      } else {
        soundEngine.playMove();
      }

      triggerCallout(expected.callout || 'Accurate', 'cyan');
      if (!chess.isCheck() && !expected.reply) {
        broadcastEngine.announceBreakthrough(expected.feedback);
      }
      setFeedback({ tone: 'good', text: expected.feedback });

      if (expected.reply) {
        const t1 = setTimeout(() => {
          if (sessionRef.current !== sid) return;
          const replyChess = new Chess(nextFen);
          const rep = replyChess.move(expected.reply);
          if (rep) {
            setFen(replyChess.fen());
            setLastMove({ from: rep.from, to: rep.to, san: rep.san });
            if (rep.captured) soundEngine.playCapture();
            else soundEngine.playMove();
          }
          setStepIndex((s) => s + 1);
          setHintLevel(0);
        }, 580);
        timersRef.current.push(t1);
      } else {
        finishMission(mistakesInMission, usedReveal);
      }
      return;
    }

    // Wrong or alternative move -> inspect engine evaluation before penalizing streak/DNA
    const fenBefore = fen;
    const fenAfter = chess.fen();
    setFen(fenAfter);
    setLastMove({ from: moveObj.from, to: moveObj.to });
    setStatus('rewinding');

    let refArrow = null;
    let evalBefore = 0;
    let evalAfter = -260;
    try {
      const [aBefore, aAfter] = await Promise.all([
        stockfishBridge.analyze(fenBefore, { depth: 6, movetime: 180, multiPv: 1 }),
        stockfishBridge.analyze(fenAfter, { depth: 6, movetime: 180, multiPv: 1 }),
      ]);
      if (sessionRef.current !== sid) return;
      evalBefore = aBefore.evalCp ?? 0;
      evalAfter = aAfter.evalCp ?? -260;
      if (aAfter.bestMove && aAfter.bestMove.length >= 4) {
        refArrow = {
          from: aAfter.bestMove.slice(0, 2),
          to: aAfter.bestMove.slice(2, 4),
          color: 'red',
        };
      }
    } catch {
      if (sessionRef.current !== sid) return;
    }

    const mult = activeMission.playerColor === 'w' ? 1 : -1;
    const pBefore = evalBefore * mult;
    const pAfter = evalAfter * mult;
    const keepsStrongWin = pBefore >= 300 && pAfter >= 300 && pBefore - pAfter <= 45;

    if (keepsStrongWin) {
      soundEngine.playHint();
      triggerCallout('Strong Alternative', 'amber');
      setFeedback({
        tone: 'good',
        text: `${moveObj.san} also keeps a winning edge (streak protected!). Try finding the thematic ${expected.move}.`,
      });
      const tAlt = setTimeout(() => {
        if (sessionRef.current !== sid) return;
        soundEngine.playRewind();
        setFen(fenBefore);
        setLastMove(null);
        setStatus('playing');
      }, 1250);
      timersRef.current.push(tAlt);
      return;
    }

    setMistakesInMission((m) => m + 1);
    soundEngine.playDefeat();
    triggerShake('heavy');
    triggerCallout('Rewinding Move', 'danger');

    setState((prev) => ({ ...prev, streak: 0 }));
    setMistakeTags((prev) => [...prev, activeMission.dnaCategory]);
    onLogBlunder(activeMission.dnaCategory);

    const human = translateMoveFeedback({
      fenBefore,
      fenAfter,
      move: moveObj,
      playerColor: activeMission.playerColor,
      evalBeforeCp: evalBefore,
      evalAfterCp: evalAfter,
    });

    if (refArrow) setRefutationArrow(refArrow);
    const errText =
      human.tone === 'blunder' || human.tone === 'inaccuracy'
        ? human.headline
        : `Not quite — ${moveObj.san} misses the tactical point. Watch the red threat arrow.`;
    broadcastEngine.announceBlunder(errText);
    setFeedback({ tone: 'danger', text: errText });

    const tRewind = setTimeout(() => {
      if (sessionRef.current !== sid) return;
      soundEngine.playRewind();
      setFen(fenBefore);
      setLastMove(null);
      setRefutationArrow(null);
      setStatus('playing');
    }, 1350);
    timersRef.current.push(tRewind);
  };

  const handleHint = useCallback(() => {
    if (status === 'solved') return;
    soundEngine.playHint();
    setHintLevel((prev) => {
      const next = Math.min(3, prev + 1);
      if (next === 3) setUsedReveal(true);
      return next;
    });
  }, [status]);

  const handleResetMission = useCallback(() => {
    clearTimers();
    sessionRef.current += 1;
    soundEngine.playRewind();
    setFen(activeMission.fen);
    setStepIndex(0);
    setLastMove(null);
    setHintLevel(0);
    setUsedReveal(false);
    setMistakesInMission(0);
    setStatus('playing');
    setFeedback(null);
    setCallout(null);
    setRefutationArrow(null);
    setSniperLocked(false);
    setLockedArrow(null);
    setDrawMode(false);
    setMistakeTags([]);
    setLastEarnedXp(0);
    startTimeRef.current = Date.now();
  }, [activeMission]);

  // Global keyboard shortcuts: Cmd/Ctrl+Z (Undo/Reset), H (Hint), R (Reset)
  useEffect(() => {
    const onHint = () => handleHint();
    const onReset = () => handleResetMission();
    window.addEventListener('protocol:hint', onHint);
    window.addEventListener('protocol:undo', onReset);
    window.addEventListener('protocol:reset', onReset);
    return () => {
      window.removeEventListener('protocol:hint', onHint);
      window.removeEventListener('protocol:undo', onReset);
      window.removeEventListener('protocol:reset', onReset);
    };
  }, [handleHint, handleResetMission]);

  const currentIdx = MISSIONS.findIndex((m) => m.id === activeMission.id);
  const nextMission = currentIdx >= 0 && currentIdx + 1 < MISSIONS.length ? MISSIONS[currentIdx + 1] : null;
  const currentWorld = WORLDS.find((w) => w.id === activeMission.worldId) || WORLDS[0];

  const handleSelectMission = (mission) => {
    setState((prev) => ({ ...prev, activeMissionId: mission.id }));
    setInspectorOpen(false);
    onSelectMissionExternal?.(mission.id);
  };

  const worldMissions = MISSIONS.filter((m) => m.worldId === selectedWorldFilter);
  const stepPct = Math.round(
    (Math.min(status === 'solved' ? activeMission.solution.length : stepIndex, activeMission.solution.length) /
      Math.max(1, activeMission.solution.length)) *
      100
  );

  const dockItems = [
    {
      id: 'undo',
      label: 'Reset',
      icon: RotateCcw,
      title: 'Reset mission (R or Cmd/Ctrl+Z)',
      onClick: handleResetMission,
    },
    {
      id: 'hint',
      label: hintLevel === 0 ? 'Hint' : hintLevel === 1 ? 'Question' : hintLevel === 2 ? 'Reveal' : 'Revealed',
      icon: Lightbulb,
      active: hintLevel > 0,
      disabled: status === 'solved' || hintLevel >= 3,
      title: 'Socratic Hint (H)',
      onClick: handleHint,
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
      id: 'mindseye',
      label: activeMission.worldId >= 3 && !sniperMode ? 'Mind’s Eye · T3–5' : sniperMode ? 'Mind’s Eye ON' : 'Mind’s Eye',
      icon: Crosshair,
      active: sniperMode,
      title: "Mind's Eye Fog-of-War (+25 XP)",
      onClick: () => {
        setSniperMode((v) => !v);
        setSniperLocked(false);
        setLockedArrow(null);
        setDrawMode(false);
      },
    },
    ...(sniperMode
      ? [
          {
            id: 'draw',
            label: drawMode ? 'Drawing Arrow' : 'Draw Arrow',
            icon: PenTool,
            tone: 'success',
            active: drawMode,
            title: 'Draw candidate arrow directly on board',
            onClick: () => setDrawMode((v) => !v),
          },
        ]
      : []),
    {
      id: 'flip',
      label: 'Flip',
      icon: RefreshCw,
      title: 'Flip board perspective',
      onClick: () => setOrientation((o) => (o === 'w' ? 'b' : 'w')),
    },
    {
      id: 'coach',
      label: '5-Tier Map',
      icon: Compass,
      active: inspectorOpen,
      title: 'Open 5-Tier World Map & Inspector',
      onClick: () => setInspectorOpen(true),
    },
  ];

  return (
    <div className="max-w-[600px] mx-auto flex flex-col gap-3">
      {/* Compact Header & 1-Line Socratic Prompt (Matte Surface) */}
      <div className="matte-card rounded-[24px] p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-mono-num font-semibold text-[var(--accent-text)] uppercase tracking-wide">
                {currentWorld.badge} · {currentWorld.elo}
              </span>
              {activeMission.isBoss && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--danger-tint)] text-[var(--danger-text)] text-[11px] font-medium">
                  <Swords className="w-3 h-3" /> Boss Battle
                </span>
              )}
              <span className="text-xs text-[var(--text-secondary)]">
                {activeMission.playerColor === 'w' ? 'White to move' : 'Black to move'}
              </span>
            </div>
            <h2 className="font-display font-semibold text-lg sm:text-xl text-[var(--text-primary)] truncate mt-0.5">
              {activeMission.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setInspectorOpen(true)}
            className="min-h-[44px] px-3.5 rounded-full matte-inset hover:border-[var(--accent)] text-xs font-medium text-[var(--text-primary)] flex items-center gap-1.5 shrink-0 cursor-pointer spring-transition transition-colors"
          >
            <Compass className="w-4 h-4 text-[var(--accent-text)]" />
            <span>Map ({currentWorld.id}/5)</span>
          </button>
        </div>

        {/* Single 1-Line Socratic Prompt */}
        <p className="text-sm text-[var(--text-primary)] leading-snug">
          {activeMission.hook}
        </p>

        {/* Whisper-Thin Progress / Momentum Bar */}
        <div
          className="h-1 rounded-full bg-[var(--surface-elevated)] overflow-hidden"
          title={`Mission Progress: Step ${Math.min(stepIndex + 1, activeMission.solution.length)} of ${activeMission.solution.length}`}
        >
          <div
            className="h-full bg-[var(--accent)] spring-transition transition-all duration-300"
            style={{ width: `${status === 'solved' ? 100 : Math.max(12, stepPct)}%` }}
          />
        </div>
      </div>

      {/* Hero Chessboard */}
      <div className="w-full max-w-[560px] mx-auto">
        <ChessBoard
          fen={fen}
          orientation={orientation}
          themeId={boardTheme}
          interactive={status === 'playing'}
          allowedColor={activeMission.playerColor}
          lastMove={lastMove}
          arrows={arrows}
          pulses={pulses}
          xray={xray}
          xrayEnabled={xrayEnabled}
          hideLegalDots={sniperMode}
          sniperMode={sniperMode}
          drawMode={drawMode}
          lockedArrow={lockedArrow}
          shakeType={shakeType}
          callout={callout}
          onMoveAttempt={handleMoveAttempt}
          onArrowDrawn={handleArrowDrawn}
        />
      </div>

      {/* Floating Liquid Glass Control Pill */}
      <div className="flex justify-center">
        <FloatingControlPill items={dockItems} />
      </div>

      {/* Progressive Disclosure: Active Feedback / Socratic Hints / Victory */}
      {feedback && status !== 'solved' && (
        <div
          className={`matte-card rounded-[20px] p-3.5 text-sm flex items-start gap-2.5 ${
            feedback.tone === 'danger'
              ? 'border-[var(--danger-border)] bg-[var(--danger-tint)] text-[var(--text-primary)]'
              : 'border-[var(--success-border)] bg-[var(--success-tint)] text-[var(--text-primary)]'
          }`}
        >
          {feedback.tone === 'danger' ? (
            <ShieldAlert className="w-4 h-4 text-[var(--danger-text)] shrink-0 mt-0.5" />
          ) : (
            <Sparkles className="w-4 h-4 text-[var(--success-text)] shrink-0 mt-0.5" />
          )}
          <div className="min-w-0">
            <p className="leading-snug">{feedback.text}</p>
            {status === 'rewinding' && (
              <span className="text-xs font-mono-num text-[var(--danger-text)] mt-0.5 inline-block">
                Rewinding move…
              </span>
            )}
          </div>
        </div>
      )}

      {hintLevel >= 1 && status !== 'solved' && (
        <div className="matte-card rounded-[20px] p-4 space-y-2 text-xs">
          <div>
            <span className="font-mono-num font-semibold text-[var(--accent-text)] uppercase">Nudge · </span>
            <span className="text-[var(--text-primary)]">{activeMission.hints.nudge.text}</span>
          </div>
          {hintLevel >= 2 && (
            <div className="pt-2 border-t border-[var(--border-hairline)]">
              <span className="font-mono-num font-semibold text-[var(--warning-text)] uppercase">Question · </span>
              <span className="text-[var(--text-primary)]">{activeMission.hints.question.text}</span>
            </div>
          )}
          {hintLevel >= 3 && (
            <div className="pt-2 border-t border-[var(--border-hairline)]">
              <span className="font-mono-num font-semibold text-[var(--success-text)] uppercase">Reveal · </span>
              <span className="text-[var(--text-primary)]">{activeMission.hints.reveal.text}</span>
            </div>
          )}
        </div>
      )}

      {status === 'solved' && (
        <VictoryOverlay
          mission={activeMission}
          stars={state.starsByMission[activeMission.id] || 3}
          accuracyPct={Math.max(
            25,
            Math.round(
              (activeMission.solution.length /
                (activeMission.solution.length + mistakesInMission)) *
                100
            ) - (usedReveal ? 15 : 0)
          )}
          mistakeTags={mistakeTags}
          streak={state.streak}
          earnedXp={lastEarnedXp}
          nextMission={nextMission}
          onNextMission={() => nextMission && handleSelectMission(nextMission)}
          onOpenMap={() => setInspectorOpen(true)}
        />
      )}

      {/* Slide-Over Inspector Sheet: 5-Tier World Map & Telemetry */}
      <InspectorSheet
        isOpen={inspectorOpen}
        onClose={() => setInspectorOpen(false)}
        title="5-Tier Campaign Map"
        subtitle="Select any unlocked strategy tier from Street Tactics to Grandmaster."
        badge={`World ${currentWorld.id} · ${MISSIONS.filter((m) => m.worldId === currentWorld.id && state.starsByMission[m.id]).length}/6 Cleared`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-[var(--text-secondary)]">
            DNA Focus: <strong className="text-[var(--text-primary)]">{activeMission.dnaCategory}</strong>
          </span>
          <button
            type="button"
            onClick={() =>
              setState((prev) => ({ ...prev, coachUnlockAll: !prev.coachUnlockAll }))
            }
            className={`min-h-[44px] px-3 rounded-full text-xs font-medium border flex items-center gap-1.5 cursor-pointer ${
              state.coachUnlockAll
                ? 'bg-[var(--warning-tint)] border-[var(--warning-border)] text-[var(--warning-text)]'
                : 'matte-card text-[var(--text-primary)]'
            }`}
          >
            {state.coachUnlockAll ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            <span>{state.coachUnlockAll ? 'All Unlocked' : 'Unlock All'}</span>
          </button>
        </div>

        {/* Tier Selector */}
        <div className="grid grid-cols-5 gap-1.5">
          {WORLDS.map((world) => {
            const unlocked = isWorldUnlocked(world);
            const selected = selectedWorldFilter === world.id;
            const stars = MISSIONS.filter((m) => m.worldId === world.id).reduce(
              (acc, m) => acc + (state.starsByMission[m.id] || 0),
              0
            );
            return (
              <button
                key={world.id}
                type="button"
                onClick={() => setSelectedWorldFilter(world.id)}
                className={`min-h-[44px] p-2 rounded-[12px] border text-left spring-transition transition-all cursor-pointer ${
                  selected
                    ? 'bg-[var(--accent)] text-white border-transparent'
                    : 'matte-card text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-mono-num font-bold">
                  <span>T{world.id}</span>
                  {!unlocked && <Lock className="w-3 h-3 opacity-70" />}
                </div>
                <div
                  className={`text-[11px] font-mono-num mt-0.5 ${
                    selected ? 'text-white/90' : 'text-[var(--warning-text)]'
                  }`}
                >
                  ★ {stars}/18
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Tier Info */}
        {(() => {
          const w = WORLDS.find((x) => x.id === selectedWorldFilter) || WORLDS[0];
          const unlocked = isWorldUnlocked(w);
          return (
            <div className="matte-card rounded-[14px] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono-num font-semibold text-[var(--accent-text)]">
                  {w.name} ({w.elo})
                </span>
                {!unlocked && (
                  <span className="text-[11px] text-[var(--warning-text)] font-mono-num">
                    {w.unlockXp} XP or T{w.id - 1} Boss
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--text-secondary)] mt-1">{w.subtitle}</p>
            </div>
          );
        })()}

        {/* Missions List */}
        <div className="space-y-2">
          {worldMissions.map((m) => {
            const worldObj = WORLDS.find((x) => x.id === m.worldId);
            const unlocked = isWorldUnlocked(worldObj);
            const stars = state.starsByMission[m.id] || 0;
            const isActive = m.id === activeMission.id;
            return (
              <button
                key={m.id}
                type="button"
                disabled={!unlocked}
                onClick={() => handleSelectMission(m)}
                className={`w-full min-h-[44px] p-3 rounded-[14px] border text-left flex items-center justify-between gap-3 spring-transition transition-all ${
                  !unlocked
                    ? 'opacity-45 cursor-not-allowed matte-card'
                    : isActive
                      ? 'bg-[var(--accent-tint)] border-[var(--accent-border)] cursor-pointer'
                      : 'matte-card hover:border-[var(--border-strong)] cursor-pointer'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono-num px-1.5 py-0.5 rounded bg-[var(--surface-elevated)] text-[var(--text-secondary)]">
                      {m.isBoss ? 'BOSS' : `M${m.order}`}
                    </span>
                    <span className="text-sm font-medium text-[var(--text-primary)] truncate">
                      {m.title}
                    </span>
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] mt-0.5">{m.theme}</div>
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  {[1, 2, 3].map((n) => (
                    <Star
                      key={n}
                      className={`w-4 h-4 ${
                        n <= stars
                          ? 'text-[var(--warning)] fill-[var(--warning)]'
                          : 'text-[var(--border-strong)]'
                      }`}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>

        {/* Compact X-Ray Legend inside Inspector */}
        <div className="matte-card rounded-[14px] p-3 space-y-2">
          <div className="text-[11px] font-mono-num font-semibold text-[var(--text-secondary)] uppercase">
            X-Ray & Board Shortcuts
          </div>
          <div className="flex flex-wrap gap-3 text-xs text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#FF453A]" /> Hanging / Pin
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#0A84FF]" /> Outpost
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#FF9F0A]" /> Tension
            </span>
          </div>
          <div className="text-[11px] text-[var(--text-muted)]">
            Shortcuts: <span className="font-mono-num">H</span> Hint ·{' '}
            <span className="font-mono-num">X</span> X-Ray ·{' '}
            <span className="font-mono-num">R</span> Reset · Right-drag draws arrows
          </div>
        </div>
      </InspectorSheet>
    </div>
  );
}
