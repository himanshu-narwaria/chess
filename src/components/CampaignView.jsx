import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { ArrowUpDown, Crosshair, Lightbulb, ListTree, Lock, LockOpen, PenTool, RotateCcw, Star } from 'lucide-react';
import { MISSIONS, WORLDS } from '../data/campaignData';
import { ChessBoard } from './ChessBoard';
import { InspectorSheet } from './InspectorSheet';
import { MenuRow, Message, PlayShell } from './PlayShell';
import { VictoryOverlay } from './VictoryOverlay';
import { computeXRayAnalysis, translateMoveFeedback } from '../engine/chessAnalytics';
import { stockfishBridge } from '../engine/stockfishBridge';
import { soundEngine } from '../utils/soundEngine';
import { broadcastEngine } from '../utils/broadcastEngine';

export function CampaignView({
  state,
  setState,
  xrayEnabled,
  boardTheme,
  onAwardXp,
  onLogBlunder,
  onIncrementQuest,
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
  const [shakeType, setShakeType] = useState(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [selectedWorldFilter, setSelectedWorldFilter] = useState(activeMission.worldId);
  const [refutationArrow, setRefutationArrow] = useState(null);
  const [sniperMode, setSniperMode] = useState(false);
  const [drawMode, setDrawMode] = useState(false);
  const [sniperLocked, setSniperLocked] = useState(false);
  const [lockedArrow, setLockedArrow] = useState(null);
  const [lastEarnedXp, setLastEarnedXp] = useState(0);
  const [lastStars, setLastStars] = useState(0);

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
    setShakeType(null);
    setRefutationArrow(null);
    setSniperLocked(false);
    setLockedArrow(null);
    setDrawMode(false);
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
      onAwardXp(25);
      setFeedback({
        tone: 'good',
        text: 'That’s the winning idea. Now play it.',
      });
    } else {
      soundEngine.playTick();
      setFeedback({
        tone: 'danger',
        text: `${from} to ${to} isn’t the winning idea. Look again and redraw.`,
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
    setLastStars(stars);

    soundEngine.playCombo(newStreak);
    const tWin = setTimeout(() => soundEngine.playVictory(), 220);
    timersRef.current.push(tWin);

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
        text: 'Draw an arrow for your move before you play it.',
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
      setFeedback({
        tone: 'good',
        text: `${moveObj.san} also wins. There’s an even stronger move, so try again.`,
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

    setState((prev) => ({ ...prev, streak: 0 }));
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
        : `${moveObj.san} misses it. The red arrow shows their best reply.`;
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
    setFeedback(null);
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
    setRefutationArrow(null);
    setSniperLocked(false);
    setLockedArrow(null);
    setDrawMode(false);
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
    setMapOpen(false);
  };

  const worldMissions = MISSIONS.filter((m) => m.worldId === selectedWorldFilter);

  let note = <Message>{activeMission.playerColor === 'w' ? 'White to move' : 'Black to move'}</Message>;
  if (feedback) note = <Message tone={feedback.tone}>{feedback.text}</Message>;
  else if (hintLevel > 0) {
    note = <Message>{activeMission.hints[['nudge', 'question', 'reveal'][hintLevel - 1]].text}</Message>;
  }

  const toggleSniper = () => {
    setSniperMode((v) => !v);
    setSniperLocked(false);
    setLockedArrow(null);
    setDrawMode(false);
  };

  return (
    <>
      <PlayShell
        title={activeMission.title}
        detail={activeMission.isBoss ? 'Boss' : `${currentIdx + 1} of ${MISSIONS.length}`}
        top={<p className="play-prompt">{activeMission.hook}</p>}
        board={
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
            onMoveAttempt={handleMoveAttempt}
            onArrowDrawn={handleArrowDrawn}
          />
        }
        message={note}
        actions={[
          {
            id: 'hint',
            label: ['Hint', 'Another hint', 'Show answer', 'Hint'][hintLevel],
            icon: Lightbulb,
            onClick: handleHint,
            disabled: hintLevel >= 3,
          },
          ...(sniperMode && !sniperLocked
            ? [{ id: 'draw', label: 'Draw arrow', icon: PenTool, active: drawMode, onClick: () => setDrawMode((v) => !v) }]
            : []),
        ]}
        panel={
          status === 'solved' && (
            <VictoryOverlay
              mission={activeMission}
              stars={lastStars}
              earnedXp={lastEarnedXp}
              nextMission={nextMission}
              onNextMission={() => handleSelectMission(nextMission)}
              onOpenMap={() => setMapOpen(true)}
            />
          )
        }
        menu={(close) => (
          <>
            <MenuRow
              icon={ListTree}
              label="All missions"
              detail={`${currentWorld.name}, level ${currentWorld.id} of ${WORLDS.length}`}
              onClick={() => {
                close();
                setMapOpen(true);
              }}
            />
            <MenuRow
              icon={RotateCcw}
              label="Restart mission"
              onClick={() => {
                close();
                handleResetMission();
              }}
            />
            <MenuRow
              icon={ArrowUpDown}
              label="Flip board"
              onClick={() => {
                close();
                setOrientation((o) => (o === 'w' ? 'b' : 'w'));
              }}
            />
            <MenuRow
              icon={Crosshair}
              label="Visualize first"
              detail="Hides move dots. Draw your idea before you play it, for 25 XP."
              checked={sniperMode}
              onClick={toggleSniper}
            />
          </>
        )}
      />

      <InspectorSheet isOpen={mapOpen} onClose={() => setMapOpen(false)} title="Missions">
        <MenuRow
          icon={state.coachUnlockAll ? LockOpen : Lock}
          label="Unlock every level"
          checked={state.coachUnlockAll}
          onClick={() => setState((prev) => ({ ...prev, coachUnlockAll: !prev.coachUnlockAll }))}
        />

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
                <div className="flex items-center justify-between text-sm font-semibold">
                  <span>{world.id}</span>
                  {!unlocked && <Lock className="w-3 h-3 opacity-70" />}
                </div>
                <div
                  className={`text-[12px] font-mono-num mt-0.5 ${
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
                <span className="text-[15px] font-semibold text-[var(--text-primary)]">
                  {w.name}
                </span>
                {!unlocked && (
                  <span className="text-[13px] text-[var(--warning-text)]">
                    Needs {w.unlockXp} XP, or beat the level {w.id - 1} boss
                  </span>
                )}
              </div>
              <p className="text-[13px] text-[var(--text-secondary)] mt-1">{w.elo}. {w.subtitle}</p>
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
                    <span className="text-[15px] font-medium text-[var(--text-primary)] truncate">
                      {m.title}
                    </span>
                  </div>
                  <div className="text-[13px] text-[var(--text-secondary)]">{m.isBoss ? `Boss: ${m.theme}` : m.theme}</div>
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

      </InspectorSheet>
    </>
  );
}
