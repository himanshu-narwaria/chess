import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  Flame,
  Play,
  RotateCcw,
  ShieldAlert,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Trophy,
  Zap,
} from 'lucide-react';
import { MISSIONS } from '../data/campaignData';
import { ChessBoard } from './ChessBoard';
import { FloatingControlPill } from './FloatingControlPill';
import { InspectorSheet } from './InspectorSheet';
import { soundEngine } from '../utils/soundEngine';
import { broadcastEngine } from '../utils/broadcastEngine';

const BLITZ_DURATION_SEC = 180;

function pickDailyBlitzDeck(seedOffset = 0) {
  const d = new Date();
  const daySeed = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate() + seedOffset;
  return [1, 2, 3, 4, 5].map((tier) => {
    const pool = MISSIONS.filter((m) => m.worldId === tier);
    return pool[(daySeed + tier * 7) % pool.length];
  });
}

function formatClock(sec) {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export function BlitzGauntletView({ state, setState, boardTheme, onAwardXp }) {
  const [seedOffset, setSeedOffset] = useState(0);
  const deck = useMemo(() => pickDailyBlitzDeck(seedOffset), [seedOffset]);

  const [phase, setPhase] = useState('ready'); // 'ready' | 'running' | 'finished'
  const [roundIdx, setRoundIdx] = useState(0);
  const [stepIdx, setStepIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(BLITZ_DURATION_SEC);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [solvedCount, setSolvedCount] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [fen, setFen] = useState(deck[0].fen);
  const [lastMove, setLastMove] = useState(null);
  const [callout, setCallout] = useState(null);
  const [shakeType, setShakeType] = useState(null);
  const [statusNote, setStatusNote] = useState(null);
  const [isNewBest, setIsNewBest] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);

  const mission = deck[roundIdx] || deck[0];
  const timerRef = useRef(null);
  const timersRef = useRef([]);
  const finishedRef = useRef(false);
  const sessionRef = useRef(0);

  const clearActionTimers = () => {
    for (const t of timersRef.current) clearTimeout(t);
    timersRef.current = [];
  };

  useEffect(() => {
    return () => {
      clearInterval(timerRef.current);
      clearActionTimers();
    };
  }, []);

  const finishRun = useCallback(
    (finalScore, finalTimeLeft) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      clearInterval(timerRef.current);
      clearActionTimers();
      setPhase('finished');
      const prevBest = state.blitzStats?.bestScore || 0;
      const beatBest = finalScore > prevBest;
      setIsNewBest(beatBest);

      if (finalScore > 0) {
        soundEngine.playVictory();
        onAwardXp(Math.round(finalScore / 10));
      } else {
        soundEngine.playDefeat();
      }

      setState((prev) => ({
        ...prev,
        blitzStats: {
          bestScore: Math.max(prev.blitzStats?.bestScore || 0, finalScore),
          bestTimeLeft: Math.max(prev.blitzStats?.bestTimeLeft || 0, finalTimeLeft),
          runs: (prev.blitzStats?.runs || 0) + 1,
        },
      }));
    },
    [state.blitzStats?.bestScore, onAwardXp, setState]
  );

  useEffect(() => {
    if (phase !== 'running') return undefined;
    timerRef.current = setInterval(() => {
      setSecondsLeft((prev) => {
        const next = prev - 1;
        if (next <= 10 && next > 0) {
          soundEngine.playTick();
        }
        if (next <= 0) {
          clearInterval(timerRef.current);
          return 0;
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(timerRef.current);
  }, [phase]);

  useEffect(() => {
    if (phase === 'running' && secondsLeft === 0) {
      finishRun(score, 0);
    }
  }, [secondsLeft, phase, score, finishRun]);

  const startGauntlet = useCallback((newSeedOffset = seedOffset) => {
    clearInterval(timerRef.current);
    clearActionTimers();
    sessionRef.current += 1;
    finishedRef.current = false;
    const nextDeck = pickDailyBlitzDeck(newSeedOffset);
    setSeedOffset(newSeedOffset);
    setPhase('running');
    setRoundIdx(0);
    setStepIdx(0);
    setSecondsLeft(BLITZ_DURATION_SEC);
    setScore(0);
    setStreak(0);
    setSolvedCount(0);
    setMistakes(0);
    setFen(nextDeck[0].fen);
    setLastMove(null);
    setCallout(null);
    setStatusNote(null);
    setIsNewBest(false);
    setInspectorOpen(false);
  }, [seedOffset]);

  // Global reset shortcut 'R'
  useEffect(() => {
    const onReset = () => startGauntlet(seedOffset);
    window.addEventListener('protocol:reset', onReset);
    return () => window.removeEventListener('protocol:reset', onReset);
  }, [startGauntlet, seedOffset]);

  const handleMoveAttempt = ({ from, to, promotion }) => {
    if (phase !== 'running') return;
    const chess = new Chess(fen);
    const expected = mission.solution[stepIdx];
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
    const ok =
      playedUci === expectedUci ||
      moveObj.san.replace(/[+#]/g, '') === expected.move.replace(/[+#]/g, '');

    const sid = sessionRef.current;

    if (ok) {
      const nextFen = chess.fen();
      setFen(nextFen);
      setLastMove({ from: moveObj.from, to: moveObj.to });
      if (chess.isCheck()) {
        soundEngine.playCheck();
        broadcastEngine.announceCheck();
      } else if (moveObj.captured) soundEngine.playCapture();
      else soundEngine.playMove();

      if (expected.reply) {
        timersRef.current.push(
          setTimeout(() => {
            if (sessionRef.current !== sid || finishedRef.current) return;
            const rChess = new Chess(nextFen);
            const rep = rChess.move(expected.reply);
            if (rep) {
              setFen(rChess.fen());
              setLastMove({ from: rep.from, to: rep.to });
            }
            setStepIdx((s) => s + 1);
          }, 300)
        );
        return;
      }

      const nextStreak = streak + 1;
      const tierPoints = mission.worldId * 120 + nextStreak * 40;
      const nextScore = score + tierPoints;
      const nextSolved = solvedCount + 1;

      soundEngine.playCombo(nextStreak);
      setScore(nextScore);
      setStreak(nextStreak);
      setSolvedCount(nextSolved);
      setCallout({ id: Date.now(), text: `+${tierPoints} pts`, tone: 'cyan' });
      setStatusNote({ tone: 'good', text: `Tier ${mission.worldId} cleared. Next wave incoming.` });

      if (roundIdx + 1 >= deck.length) {
        const timeBonus = secondsLeft * 4;
        const totalFinal = nextScore + timeBonus;
        setScore(totalFinal);
        timersRef.current.push(
          setTimeout(() => {
            if (sessionRef.current === sid) finishRun(totalFinal, secondsLeft);
          }, 450)
        );
      } else {
        timersRef.current.push(
          setTimeout(() => {
            if (sessionRef.current !== sid || finishedRef.current) return;
            const nextRound = roundIdx + 1;
            setRoundIdx(nextRound);
            setStepIdx(0);
            setFen(deck[nextRound].fen);
            setLastMove(null);
            setStatusNote(null);
          }, 480)
        );
      }
      return;
    }

    const prevFen = fen;
    setFen(chess.fen());
    setMistakes((m) => m + 1);
    setStreak(0);
    setSecondsLeft((s) => Math.max(0, s - 5));
    soundEngine.playDefeat();
    broadcastEngine.announceBlunder('Five-second penalty—keep calculating!');
    setShakeType('heavy');
    timersRef.current.push(setTimeout(() => sessionRef.current === sid && setShakeType(null), 320));
    setCallout({ id: Date.now(), text: '-5s Penalty', tone: 'danger' });
    setStatusNote({ tone: 'danger', text: `${moveObj.san} blundered 5 seconds — try again.` });

    timersRef.current.push(
      setTimeout(() => {
        if (sessionRef.current !== sid || finishedRef.current) return;
        soundEngine.playRewind();
        setFen(prevFen);
      }, 650)
    );
  };

  const timerPct = Math.round((secondsLeft / BLITZ_DURATION_SEC) * 100);
  const totalAttempts = solvedCount + mistakes;
  const accuracyPct = totalAttempts > 0 ? Math.round((solvedCount / totalAttempts) * 100) : 100;

  const dockItems = [
    {
      id: 'retry',
      label: phase === 'ready' ? 'Start Blitz' : 'Restart',
      icon: phase === 'ready' ? Play : RotateCcw,
      active: phase === 'ready',
      title: 'Start or restart 3-minute gauntlet (R)',
      onClick: () => startGauntlet(seedOffset),
    },
    {
      id: 'shuffle',
      label: 'Shuffle Deck',
      icon: Shuffle,
      title: 'Generate a fresh 5-tier blitz deck',
      onClick: () => startGauntlet(seedOffset + 1),
    },
    {
      id: 'telemetry',
      label: 'Waves & Rules',
      icon: SlidersHorizontal,
      active: inspectorOpen,
      title: 'Inspect Blitz Telemetry & Rules',
      onClick: () => setInspectorOpen(true),
    },
  ];

  return (
    <div className="max-w-[600px] mx-auto flex flex-col gap-3">
      {/* Compact Clock + Whisper-thin Timer + Prompt */}
      <div className="matte-card rounded-[24px] p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-mono-num">
              <span className="text-[var(--warning-text)] font-semibold">DAILY 3-MIN BLITZ</span>
              <span className="text-[var(--text-muted)]">·</span>
              <span className="text-[var(--text-secondary)]">
                Wave {Math.min(roundIdx + 1, 5)}/5 · Tier {mission.worldId}
              </span>
            </div>
            <p className="text-sm font-medium text-[var(--text-primary)] truncate mt-0.5">
              {phase === 'running' ? `${mission.title}: ${mission.hook}` : '5 rapid escalating missions · -5s blunder penalty'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline font-mono-num text-xs text-[var(--accent-text)] font-semibold">
              {score} pts
            </span>
            <div
              className={`min-h-[44px] px-3.5 rounded-full border font-mono-num font-semibold text-sm flex items-center gap-1.5 ${
                secondsLeft <= 20 && phase === 'running'
                  ? 'bg-[var(--danger-tint)] border-[var(--danger-border)] text-[var(--danger-text)]'
                  : 'matte-inset text-[var(--text-primary)]'
              }`}
            >
              <Timer className="w-4 h-4" />
              <span>{formatClock(secondsLeft)}</span>
            </div>
          </div>
        </div>

        {/* Whisper-Thin Time Bar */}
        <div className="h-1 rounded-full bg-[var(--surface-elevated)] overflow-hidden">
          <div
            className="h-full spring-transition transition-all duration-500"
            style={{
              width: `${timerPct}%`,
              backgroundColor: secondsLeft <= 20 ? '#FF453A' : secondsLeft <= 60 ? '#FF9F0A' : '#0A84FF',
            }}
          />
        </div>
      </div>

      {/* Hero Chessboard */}
      <div className="w-full max-w-[560px] mx-auto relative">
        <ChessBoard
          fen={fen}
          orientation={mission.playerColor}
          themeId={boardTheme}
          interactive={phase === 'running'}
          allowedColor={mission.playerColor}
          lastMove={lastMove}
          shakeType={shakeType}
          callout={callout}
          onMoveAttempt={handleMoveAttempt}
        />

        {phase === 'ready' && (
          <div className="absolute inset-0 z-40 bg-[var(--scrim)] backdrop-blur-[3px] rounded-[18px] flex items-center justify-center p-5 text-center">
            <div className="liquid-glass rounded-[28px] p-6 max-w-sm space-y-4 animate-modal-pop">
              <div className="w-12 h-12 rounded-full bg-[var(--warning-tint)] text-[var(--warning-text)] flex items-center justify-center mx-auto">
                <Zap className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-display font-semibold text-xl text-[var(--text-primary)]">
                  3-Minute Blitz Gauntlet
                </h3>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
                  Solve 5 escalating waves from Tier 1 to Tier 5 before the clock expires.
                </p>
              </div>
              <div className="text-xs font-mono-num text-[var(--accent-text)] font-medium">
                Personal Best: {state.blitzStats?.bestScore || 0} pts
              </div>
              <button
                type="button"
                onClick={() => startGauntlet(seedOffset)}
                className="w-full min-h-[44px] rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-display font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-white" />
                <span>Start 3-Minute Gauntlet</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Floating Liquid Glass Control Pill */}
      <div className="flex justify-center">
        <FloatingControlPill items={dockItems} />
      </div>

      {/* Inline Status / Finished Summary */}
      {phase === 'running' && statusNote && (
        <div
          className={`matte-card rounded-[20px] p-3.5 text-sm flex items-center gap-2.5 ${
            statusNote.tone === 'danger'
              ? 'border-[var(--danger-border)] bg-[var(--danger-tint)]'
              : 'border-[var(--success-border)] bg-[var(--success-tint)]'
          }`}
        >
          {statusNote.tone === 'danger' ? (
            <ShieldAlert className="w-4 h-4 text-[var(--danger-text)] shrink-0" />
          ) : (
            <Sparkles className="w-4 h-4 text-[var(--success-text)] shrink-0" />
          )}
          <span className="text-[var(--text-primary)]">{statusNote.text}</span>
        </div>
      )}

      {phase === 'finished' && (
        <div className="matte-card rounded-[24px] p-5 space-y-4 animate-modal-pop border-[var(--accent-border)]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-[var(--warning-text)]" />
              <h3 className="font-display font-semibold text-base text-[var(--text-primary)]">
                {solvedCount === 5 ? 'Gauntlet Cleared' : 'Time Expired'}
              </h3>
            </div>
            {isNewBest && (
              <span className="px-2.5 py-0.5 rounded-full bg-[var(--warning-tint)] text-[var(--warning-text)] text-xs font-mono-num font-semibold">
                New High Score
              </span>
            )}
          </div>

          <div className="grid grid-cols-4 gap-2 text-center text-xs">
            <div className="matte-inset rounded-[12px] p-2.5">
              <div className="text-[var(--text-muted)]">Score</div>
              <div className="font-mono-num font-semibold text-[var(--accent-text)] mt-0.5">{score}</div>
            </div>
            <div className="matte-inset rounded-[12px] p-2.5">
              <div className="text-[var(--text-muted)]">Waves</div>
              <div className="font-mono-num font-semibold text-[var(--text-primary)] mt-0.5">{solvedCount}/5</div>
            </div>
            <div className="matte-inset rounded-[12px] p-2.5">
              <div className="text-[var(--text-muted)]">Accuracy</div>
              <div className="font-mono-num font-semibold text-[var(--text-primary)] mt-0.5">{accuracyPct}%</div>
            </div>
            <div className="matte-inset rounded-[12px] p-2.5">
              <div className="text-[var(--text-muted)]">Left</div>
              <div className="font-mono-num font-semibold text-[var(--success-text)] mt-0.5">{formatClock(secondsLeft)}</div>
            </div>
          </div>
        </div>
      )}

      {/* Slide-Over Telemetry & Rules Inspector */}
      <InspectorSheet
        isOpen={inspectorOpen}
        onClose={() => setInspectorOpen(false)}
        title="Blitz Telemetry & Waves"
        subtitle="Rapid calculation against a shrinking 3-minute clock."
        badge={`Best: ${state.blitzStats?.bestScore || 0} pts`}
      >
        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          <div className="matte-card rounded-[14px] p-3">
            <div className="text-[var(--text-muted)]">Score</div>
            <div className="font-mono-num font-semibold text-base text-[var(--accent-text)]">{score}</div>
          </div>
          <div className="matte-card rounded-[14px] p-3">
            <div className="text-[var(--text-muted)]">Streak</div>
            <div className="font-mono-num font-semibold text-base text-[var(--warning-text)] inline-flex items-center justify-center gap-1">
              <Flame className="w-4 h-4" /> {streak}
            </div>
          </div>
          <div className="matte-card rounded-[14px] p-3">
            <div className="text-[var(--text-muted)]">Personal Best</div>
            <div className="font-mono-num font-semibold text-base text-[var(--success-text)]">
              {state.blitzStats?.bestScore || 0}
            </div>
          </div>
        </div>

        <div className="matte-card rounded-[16px] p-3.5 space-y-2.5">
          <div className="text-xs font-medium text-[var(--text-primary)]">5-Wave Progression</div>
          <div className="grid grid-cols-5 gap-1.5">
            {deck.map((m, idx) => (
              <div
                key={m.id}
                className={`rounded-[10px] py-2 text-center text-xs font-mono-num font-semibold ${
                  idx < roundIdx || (phase === 'finished' && idx < solvedCount)
                    ? 'bg-[var(--success-tint)] text-[var(--success-text)]'
                    : idx === roundIdx
                      ? 'bg-[var(--accent-tint)] text-[var(--accent-text)] border border-[var(--accent-border)]'
                      : 'matte-inset text-[var(--text-muted)]'
                }`}
              >
                T{m.worldId}
              </div>
            ))}
          </div>
        </div>

        <div className="matte-card rounded-[16px] p-3.5 space-y-1.5 text-xs text-[var(--text-secondary)]">
          <div className="font-medium text-[var(--text-primary)]">Rules</div>
          <ul className="space-y-1 list-disc pl-4">
            <li>5 escalating tactical scenarios from Tier 1 to Tier 5.</li>
            <li>Consecutive clean solves build streak bonus multipliers.</li>
            <li>Wrong moves incur a -5s time penalty with instant rewind.</li>
            <li>Remaining seconds award bonus points upon completion.</li>
          </ul>
        </div>
      </InspectorSheet>
    </div>
  );
}
