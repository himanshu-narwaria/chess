import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  Compass,
  Crosshair,
  Eye,
  Lightbulb,
  Lock,
  PenTool,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Star,
  Swords,
  Unlock,
} from 'lucide-react';
import { MISSIONS, WORLDS } from '../data/campaignData';
import { ChessBoard } from './ChessBoard';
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
  const [showWorldMap, setShowWorldMap] = useState(false);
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

  const clearTimers = () => {
    for (const t of timersRef.current) clearTimeout(t);
    timersRef.current = [];
  };

  // Reset board whenever active mission changes
  useEffect(() => {
    clearTimers();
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
    const t = setTimeout(() => setShakeType(null), 420);
    timersRef.current.push(t);
  };

  const triggerCallout = (text, tone = 'cyan') => {
    setCallout({ id: Date.now() + Math.random(), text, tone });
  };

  // Compute dynamic visual overlays (intro + hint + refutation)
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
    // Also unlock if previous tier boss is beaten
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
      triggerCallout('TARGET LOCKED! +25 XP', 'cyan');
      onAwardXp(25);
      setFeedback({
        tone: 'good',
        text: 'Mind’s Eye locked onto the winning strike! Execute the move now.',
      });
    } else {
      soundEngine.playTick();
      setFeedback({
        tone: 'danger',
        text: `Arrow ${from}→${to} missed the winning threat—re-visualize and redraw!`,
      });
    }
  };

  const handleMoveAttempt = async ({ from, to, promotion }) => {
    if (status !== 'playing') return;

    if (sniperMode && !sniperLocked) {
      soundEngine.playTick();
      setFeedback({
        tone: 'danger',
        text: 'Sniper Mode active: draw your candidate threat arrow (right-click or Draw Arrow) before moving!',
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

    const playedUci = `${moveObj.from}${moveObj.to}${moveObj.promotion || ''}`;
    const expectedUci = `${expected.from}${expected.to}${expected.promotion || ''}`;
    const isCorrect =
      moveObj.san.replace(/[+#]/g, '') === expected.move.replace(/[+#]/g, '') ||
      playedUci === expectedUci;

    if (isCorrect) {
      const nextFen = chess.fen();
      setFen(nextFen);
      setLastMove({ from: moveObj.from, to: moveObj.to });
      setRefutationArrow(null);
      setLockedArrow(null);
      setSniperLocked(false);

      // Tactile juice
      if (chess.isCheckmate()) {
        soundEngine.playCheck();
        triggerShake('heavy');
        broadcastEngine.announceBreakthrough('Checkmate delivered! Absolute precision!');
      } else if (chess.isCheck()) {
        soundEngine.playCheck();
        triggerShake('light');
        broadcastEngine.announceCheck();
      } else if (moveObj.captured) {
        soundEngine.playCapture();
        triggerShake('light');
      } else {
        soundEngine.playMove();
      }

      triggerCallout(expected.callout || 'SHARP!', 'cyan');
      if (!chess.isCheck() && !expected.reply) {
        broadcastEngine.announceBreakthrough(expected.feedback);
      }
      setFeedback({ tone: 'good', text: expected.feedback });

      if (expected.reply) {
        // Play forced opponent response cleanly after a snappy beat
        const t1 = setTimeout(() => {
          const replyChess = new Chess(nextFen);
          const rep = replyChess.move(expected.reply);
          if (rep) {
            setFen(replyChess.fen());
            setLastMove({ from: rep.from, to: rep.to });
            if (rep.captured) soundEngine.playCapture();
            else soundEngine.playMove();
          }
          setStepIndex((s) => s + 1);
          setHintLevel(0);
        }, 480);
        timersRef.current.push(t1);
      } else {
        // Mission Complete!
        finishMission(mistakesInMission, usedReveal);
      }
      return;
    }

    // Wrong move -> No-punishment "Blunder Rewind" with human-English explanation!
    const fenBefore = fen;
    const fenAfter = chess.fen();
    setFen(fenAfter);
    setLastMove({ from: moveObj.from, to: moveObj.to });
    setMistakesInMission((m) => m + 1);
    setStatus('rewinding');

    soundEngine.playDefeat();
    triggerShake('heavy');
    triggerCallout('REWINDING...', 'danger');

    // Reset streak and log DNA blunder
    setState((prev) => ({ ...prev, streak: 0 }));
    setMistakeTags((prev) => [...prev, activeMission.dnaCategory]);
    onLogBlunder(activeMission.dnaCategory);

    // Ask engine quickly for a refutation arrow + human-English translation
    let refArrow = null;
    let evalBefore = 0;
    let evalAfter = -260;
    try {
      const [aBefore, aAfter] = await Promise.all([
        stockfishBridge.analyze(fenBefore, { depth: 6, movetime: 180, multiPv: 1 }),
        stockfishBridge.analyze(fenAfter, { depth: 6, movetime: 180, multiPv: 1 }),
      ]);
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
      // fallback already handled
    }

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
        : `Not quite — ${moveObj.san} misses the strategic pulse. Watch the red threat and try again!`;
    broadcastEngine.announceBlunder(errText);
    setFeedback({
      tone: 'danger',
      text: errText,
    });

    // Smoothly rewind in slow motion after showing why it failed
    const tRewind = setTimeout(() => {
      soundEngine.playRewind();
      setFen(fenBefore);
      setLastMove(null);
      setRefutationArrow(null);
      setStatus('playing');
    }, 1350);
    timersRef.current.push(tRewind);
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
    triggerCallout(activeMission.isBoss ? 'BOSS CRUSHED!' : 'PROTOCOL MASTERED!', 'cyan');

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

  const handleHint = () => {
    soundEngine.playHint();
    setHintLevel((prev) => {
      const next = Math.min(3, prev + 1);
      if (next === 3) setUsedReveal(true);
      return next;
    });
  };

  const handleResetMission = () => {
    clearTimers();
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
  };

  const currentIdx = MISSIONS.findIndex((m) => m.id === activeMission.id);
  const nextMission = currentIdx >= 0 && currentIdx + 1 < MISSIONS.length ? MISSIONS[currentIdx + 1] : null;
  const currentWorld = WORLDS.find((w) => w.id === activeMission.worldId) || WORLDS[0];

  const handleSelectMission = (mission) => {
    setState((prev) => ({ ...prev, activeMissionId: mission.id }));
    setShowWorldMap(false);
    onSelectMissionExternal?.(mission.id);
  };

  const worldMissions = MISSIONS.filter((m) => m.worldId === selectedWorldFilter);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left/Main Column: Interactive Chessboard */}
      <div className="lg:col-span-7 flex flex-col gap-3">
        {/* Compact Mission Banner directly above board */}
        <div className="glass-panel rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded-md text-[11px] font-mono-num font-bold uppercase tracking-wider bg-cyan-500/15 text-cyan-300 border border-cyan-400/30">
                {currentWorld.badge} · {currentWorld.elo}
              </span>
              {activeMission.isBoss && (
                <span className="px-2 py-0.5 rounded-md text-[11px] font-mono-num font-bold uppercase tracking-wider bg-rose-500/20 text-rose-300 border border-rose-400/40 flex items-center gap-1">
                  <Swords className="w-3 h-3" /> Boss Battle
                </span>
              )}
              <span className="text-xs text-slate-400 font-medium">
                {activeMission.playerColor === 'w' ? 'White to move' : 'Black to move'}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-display font-bold text-white truncate mt-0.5">
              {activeMission.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setShowWorldMap((v) => !v)}
            className="shrink-0 px-3 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 border border-slate-600/50 text-xs font-semibold text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Compass className="w-4 h-4 text-cyan-400" />
            <span>{showWorldMap ? 'Hide Map' : '5-Tier Map'}</span>
          </button>
        </div>

        {/* Playable Board */}
        <div className="w-full max-w-[530px] mx-auto">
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

        {/* Quick Board Control Bar */}
        <div className="w-full max-w-[530px] mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleXray}
              className={`px-2.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                xrayEnabled
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 shadow-[0_0_18px_rgba(34,211,238,0.28)]'
                  : 'bg-slate-900/80 border-slate-700/70 text-slate-300 hover:border-cyan-500/50'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>X-Ray {xrayEnabled ? 'ON' : 'OFF'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSniperMode((v) => !v);
                setSniperLocked(false);
                setLockedArrow(null);
                setDrawMode(false);
              }}
              className={`px-2.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                sniperMode
                  ? 'bg-indigo-500/25 border-indigo-400 text-indigo-100 shadow-[0_0_16px_rgba(129,140,248,0.3)]'
                  : activeMission.worldId >= 3
                    ? 'bg-indigo-950/50 border-indigo-500/45 text-indigo-200 hover:border-indigo-400'
                    : 'bg-slate-900/80 border-slate-700/70 text-slate-300 hover:border-indigo-400/50'
              }`}
              title="Mind's Eye Fog-of-War: Hide legal dots and draw candidate threat arrow before moving (+25 XP)"
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span>Mind’s Eye {sniperMode ? 'ON' : activeMission.worldId >= 3 ? '· T3–5' : ''}</span>
            </button>

            {sniperMode && (
              <button
                type="button"
                onClick={() => setDrawMode((v) => !v)}
                className={`px-2.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                  drawMode
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                    : 'bg-slate-900/80 border-slate-700 text-slate-300'
                }`}
              >
                <PenTool className="w-3.5 h-3.5" />
                <span>{drawMode ? 'Drawing Arrow' : 'Draw Arrow'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
              className="px-2.5 py-2 rounded-xl bg-slate-900/80 border border-slate-700/70 hover:border-slate-500 text-xs font-semibold text-slate-300 cursor-pointer"
            >
              Flip
            </button>
          </div>

          <button
            type="button"
            onClick={handleResetMission}
            className="px-2.5 py-2 rounded-xl bg-slate-900/80 border border-slate-700/70 hover:border-slate-500 text-xs font-semibold text-slate-300 flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>

        {/* Compact X-Ray Legend when active */}
        {xrayEnabled && (
          <div className="w-full max-w-[530px] mx-auto glass-panel rounded-xl px-3 py-2 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] text-slate-300">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" /> Hanging
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3.5 h-0.5 bg-rose-400 inline-block" /> Pin Laser
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm border border-cyan-400 bg-cyan-400/20 inline-block" /> Outpost
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500/45 inline-block" /> Weak Heatmap
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3.5 h-0.5 border-t border-dashed border-amber-400 inline-block" /> Tension
            </span>
          </div>
        )}
      </div>

      {/* Right Column: Tactical Coach HUD or World Map */}
      <div className="lg:col-span-5 flex flex-col gap-4">
        {showWorldMap ? (
          <div className="glass-panel rounded-2xl p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-bold text-base text-white">5-Tier Campaign Map</h3>
                <p className="text-xs text-slate-400">From Street Tactics (400) to Grandmaster Arena (1900+).</p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setState((prev) => ({ ...prev, coachUnlockAll: !prev.coachUnlockAll }))
                }
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border flex items-center gap-1 cursor-pointer ${
                  state.coachUnlockAll
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                    : 'bg-slate-800/80 border-slate-700 text-slate-300'
                }`}
                title="Unlock all 5 tiers immediately to explore any Elo level"
              >
                {state.coachUnlockAll ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                <span>{state.coachUnlockAll ? 'All Unlocked' : 'Unlock All'}</span>
              </button>
            </div>

            {/* Tier Selector Tabs */}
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
                    className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                      selected
                        ? 'bg-cyan-500/18 border-cyan-400 text-white'
                        : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono-num font-bold">
                      <span>T{world.id}</span>
                      {!unlocked && <Lock className="w-3 h-3 text-slate-500" />}
                    </div>
                    <div className="text-[11px] font-semibold truncate mt-0.5 text-slate-200">
                      {world.name.replace(/^The\s+/, '').split(' ')[0]}
                    </div>
                    <div className="text-[10px] text-amber-300 font-mono-num mt-0.5">
                      ★ {stars}/18
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected Tier Header */}
            {(() => {
              const w = WORLDS.find((x) => x.id === selectedWorldFilter) || WORLDS[0];
              const unlocked = isWorldUnlocked(w);
              return (
                <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono-num font-bold text-cyan-300">
                      {w.name} ({w.elo})
                    </span>
                    {!unlocked && (
                      <span className="text-[11px] text-amber-300 font-mono-num">
                        Requires {w.unlockXp} XP or Beat T{w.id - 1} Boss
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-300 mt-1">{w.subtitle}</p>
                </div>
              );
            })()}

            {/* Mission Grid */}
            <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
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
                    className={`w-full p-3 rounded-xl border text-left flex items-center justify-between gap-3 transition-all ${
                      !unlocked
                        ? 'opacity-45 cursor-not-allowed bg-slate-900/40 border-slate-800/60'
                        : isActive
                          ? 'bg-cyan-500/15 border-cyan-400/70 cursor-pointer'
                          : 'bg-slate-900/75 border-slate-800 hover:border-slate-600 cursor-pointer'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono-num px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                          {m.isBoss ? 'BOSS' : `M${m.order}`}
                        </span>
                        <span className="text-sm font-semibold text-white truncate">{m.title}</span>
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">{m.theme}</div>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      {[1, 2, 3].map((n) => (
                        <Star
                          key={n}
                          className={`w-4 h-4 ${
                            n <= stars ? 'text-amber-400 fill-amber-400' : 'text-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="glass-panel rounded-2xl p-5 space-y-4">
            {/* Play-First Scenario Hook (Max 1 punchy sentence!) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono-num uppercase tracking-widest text-cyan-300 font-bold">
                  Mission Crisis · Step {Math.min(stepIndex + 1, activeMission.solution.length)}/{activeMission.solution.length}
                </span>
                <span className="text-[11px] font-mono-num text-slate-400">
                  DNA: {activeMission.dnaCategory}
                </span>
              </div>

              <div className="rounded-xl bg-slate-900/85 border border-cyan-500/25 p-3.5">
                <p className="text-sm sm:text-base font-medium text-slate-100 leading-snug">
                  {activeMission.hook}
                </p>
              </div>
            </div>

            {/* Live Tactical Feedback / Rewind Explanation */}
            {feedback && (
              <div
                className={`rounded-xl p-3.5 border text-sm font-medium flex items-start gap-2.5 ${
                  feedback.tone === 'danger'
                    ? 'bg-rose-950/60 border-rose-500/50 text-rose-100'
                    : 'bg-emerald-950/50 border-emerald-500/45 text-emerald-100'
                }`}
              >
                {feedback.tone === 'danger' ? (
                  <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                ) : (
                  <Sparkles className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <p className="leading-snug">{feedback.text}</p>
                  {status === 'rewinding' && (
                    <span className="text-[11px] font-mono-num text-rose-300 mt-1 inline-block">
                      Auto-rewinding blunder in slow motion...
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* 3-Level Socratic Hint System */}
            {status !== 'solved' && (
              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleHint}
                  disabled={hintLevel >= 3}
                  className={`w-full py-2.5 px-4 rounded-xl border font-semibold text-sm flex items-center justify-center gap-2 transition-all ${
                    hintLevel >= 3
                      ? 'bg-slate-900/50 border-slate-800 text-slate-500 cursor-default'
                      : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-400/45 text-amber-200 cursor-pointer'
                  }`}
                >
                  <Lightbulb className="w-4 h-4 text-amber-300" />
                  <span>
                    {hintLevel === 0 && 'Socratic Hint 1: Nudge'}
                    {hintLevel === 1 && 'Socratic Hint 2: Tactical Question'}
                    {hintLevel === 2 && 'Socratic Hint 3: Reveal Winning Move'}
                    {hintLevel >= 3 && 'Winning Move Revealed on Board'}
                  </span>
                </button>

                {hintLevel >= 1 && (
                  <div className="rounded-xl bg-slate-900/80 border border-slate-700/70 p-3 space-y-2 text-xs">
                    <div>
                      <span className="font-mono-num font-bold text-cyan-300 uppercase">Nudge: </span>
                      <span className="text-slate-200">{activeMission.hints.nudge.text}</span>
                    </div>
                    {hintLevel >= 2 && (
                      <div className="pt-1.5 border-t border-slate-800">
                        <span className="font-mono-num font-bold text-amber-300 uppercase">Question: </span>
                        <span className="text-slate-200">{activeMission.hints.question.text}</span>
                      </div>
                    )}
                    {hintLevel >= 3 && (
                      <div className="pt-1.5 border-t border-slate-800">
                        <span className="font-mono-num font-bold text-emerald-300 uppercase">Reveal: </span>
                        <span className="text-emerald-100">{activeMission.hints.reveal.text}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Solved Card: Confetti Victory Sequence, Accuracy %, Mistake Tags, One-Click Next */}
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
                onOpenMap={() => setShowWorldMap(true)}
              />
            )}

            {/* Quick World Progress Footer */}
            <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
              <span>
                World {currentWorld.id}:{' '}
                <strong className="text-slate-200">
                  {
                    MISSIONS.filter(
                      (m) => m.worldId === currentWorld.id && state.starsByMission[m.id]
                    ).length
                  }
                  /6
                </strong>{' '}
                Cleared
              </span>
              <span className="font-mono-num">Right-click to draw arrows</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
