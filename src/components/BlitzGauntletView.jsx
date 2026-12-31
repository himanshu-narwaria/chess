import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  Flame,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Timer,
  Trophy,
  Zap,
} from 'lucide-react';
import { MISSIONS } from '../data/campaignData';
import { ChessBoard } from './ChessBoard';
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

  const mission = deck[roundIdx] || deck[0];
  const timerRef = useRef(null);

  const finishRun = (finalScore, finalTimeLeft) => {
    clearInterval(timerRef.current);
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
  };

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
  }, [secondsLeft, phase]);

  const startGauntlet = (newSeedOffset = seedOffset) => {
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
  };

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
        setTimeout(() => {
          const rChess = new Chess(nextFen);
          const rep = rChess.move(expected.reply);
          if (rep) {
            setFen(rChess.fen());
            setLastMove({ from: rep.from, to: rep.to });
          }
          setStepIdx((s) => s + 1);
        }, 300);
        return;
      }

      // Round cleared!
      const nextStreak = streak + 1;
      const tierPoints = mission.worldId * 120 + nextStreak * 40;
      const nextScore = score + tierPoints;
      const nextSolved = solvedCount + 1;

      soundEngine.playCombo(nextStreak);
      setScore(nextScore);
      setStreak(nextStreak);
      setSolvedCount(nextSolved);
      setCallout({ id: Date.now(), text: `+${tierPoints} PTS!`, tone: 'cyan' });
      setStatusNote({ tone: 'good', text: `Tier ${mission.worldId} cleared! Next wave incoming...` });

      if (roundIdx + 1 >= deck.length) {
        const timeBonus = secondsLeft * 4;
        const totalFinal = nextScore + timeBonus;
        setScore(totalFinal);
        setTimeout(() => finishRun(totalFinal, secondsLeft), 450);
      } else {
        setTimeout(() => {
          const nextRound = roundIdx + 1;
          setRoundIdx(nextRound);
          setStepIdx(0);
          setFen(deck[nextRound].fen);
          setLastMove(null);
          setStatusNote(null);
        }, 480);
      }
      return;
    }

    // Wrong move -> -5s time penalty and instant rewind
    const prevFen = fen;
    setFen(chess.fen());
    setMistakes((m) => m + 1);
    setStreak(0);
    setSecondsLeft((s) => Math.max(0, s - 5));
    soundEngine.playDefeat();
    broadcastEngine.announceBlunder('Five-second penalty—keep calculating!');
    setShakeType('heavy');
    setTimeout(() => setShakeType(null), 350);
    setCallout({ id: Date.now(), text: '-5s PENALTY!', tone: 'danger' });
    setStatusNote({ tone: 'danger', text: `${moveObj.san} blundered 5 seconds — try again!` });

    setTimeout(() => {
      soundEngine.playRewind();
      setFen(prevFen);
    }, 650);
  };

  const timerPct = Math.round((secondsLeft / BLITZ_DURATION_SEC) * 100);
  const totalAttempts = solvedCount + mistakes;
  const accuracyPct = totalAttempts > 0 ? Math.round((solvedCount / totalAttempts) * 100) : 100;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Blitz Board */}
      <div className="lg:col-span-7 flex flex-col gap-3">
        <div className="glass-panel rounded-2xl px-4 py-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/40 text-[11px] font-mono-num font-bold text-amber-300 flex items-center gap-1">
                <Zap className="w-3.5 h-3.5" /> DAILY 3-MIN BLITZ
              </span>
              <span className="text-xs font-mono-num text-slate-300">
                Wave {Math.min(roundIdx + 1, 5)}/5 · Tier {mission.worldId}
              </span>
            </div>

            <div
              className={`px-3 py-1 rounded-xl border font-mono-num font-bold text-base flex items-center gap-1.5 ${
                secondsLeft <= 20
                  ? 'bg-rose-500/20 border-rose-400 text-rose-300 animate-pulse'
                  : 'bg-slate-900/90 border-cyan-500/40 text-cyan-200'
              }`}
            >
              <Timer className="w-4 h-4" />
              <span>{formatClock(secondsLeft)}</span>
            </div>
          </div>

          {/* Shrinking Time Bar */}
          <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-500 ${
                secondsLeft <= 20
                  ? 'bg-rose-500'
                  : secondsLeft <= 60
                    ? 'bg-amber-400'
                    : 'bg-gradient-to-r from-cyan-400 to-emerald-400'
              }`}
              style={{ width: `${timerPct}%` }}
            />
          </div>
        </div>

        <div className="w-full max-w-[530px] mx-auto relative">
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
            <div className="absolute inset-0 z-40 bg-slate-950/80 backdrop-blur-sm rounded-xl flex items-center justify-center p-6 text-center">
              <div className="glass-panel rounded-2xl p-6 max-w-sm space-y-4 border border-amber-400/45">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center mx-auto">
                  <Zap className="w-6 h-6 text-amber-300" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-xl text-white">
                    3-Minute Blitz Gauntlet
                  </h3>
                  <p className="text-xs text-slate-300 mt-1">
                    5 rapid escalating missions from Tier 1 to Tier 5. Wrong moves cost 5 seconds!
                  </p>
                </div>
                <div className="text-xs font-mono-num text-amber-300">
                  Personal Best: {state.blitzStats?.bestScore || 0} pts
                </div>
                <button
                  type="button"
                  onClick={() => startGauntlet(seedOffset)}
                  className="w-full py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-slate-950" />
                  <span>Start 3-Minute Gauntlet</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right: Blitz Telemetry & Summary */}
      <div className="lg:col-span-5 space-y-4">
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3">
              <div className="text-[10px] font-mono-num uppercase text-slate-400">Score</div>
              <div className="text-lg font-mono-num font-bold text-cyan-300">{score}</div>
            </div>
            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3">
              <div className="text-[10px] font-mono-num uppercase text-slate-400">Streak</div>
              <div className="text-lg font-mono-num font-bold text-amber-300 flex items-center justify-center gap-1">
                <Flame className="w-4 h-4" />
                {streak}
              </div>
            </div>
            <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3">
              <div className="text-[10px] font-mono-num uppercase text-slate-400">Best</div>
              <div className="text-lg font-mono-num font-bold text-emerald-300">
                {state.blitzStats?.bestScore || 0}
              </div>
            </div>
          </div>

          {phase === 'running' && (
            <>
              <div className="rounded-xl bg-slate-900/85 border border-cyan-500/25 p-3.5 space-y-1">
                <div className="text-[11px] font-mono-num uppercase text-cyan-300 font-bold">
                  Wave {roundIdx + 1}: {mission.title} (Tier {mission.worldId})
                </div>
                <p className="text-sm font-medium text-slate-100 leading-snug">{mission.hook}</p>
              </div>

              {statusNote && (
                <div
                  className={`rounded-xl p-3 border text-xs font-semibold flex items-center gap-2 ${
                    statusNote.tone === 'danger'
                      ? 'bg-rose-950/60 border-rose-500/50 text-rose-100'
                      : 'bg-emerald-950/55 border-emerald-500/45 text-emerald-100'
                  }`}
                >
                  {statusNote.tone === 'danger' ? (
                    <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                  ) : (
                    <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                  )}
                  <span>{statusNote.text}</span>
                </div>
              )}

              {/* Wave Progress Dots */}
              <div className="grid grid-cols-5 gap-1.5">
                {deck.map((m, idx) => (
                  <div
                    key={m.id}
                    className={`rounded-lg py-1.5 text-center text-[11px] font-mono-num font-bold border ${
                      idx < roundIdx || (phase === 'finished' && idx < solvedCount)
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                        : idx === roundIdx
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                          : 'bg-slate-900/70 border-slate-800 text-slate-500'
                    }`}
                  >
                    T{m.worldId}
                  </div>
                ))}
              </div>
            </>
          )}

          {phase === 'finished' && (
            <div className="rounded-2xl bg-gradient-to-br from-amber-950/70 via-slate-900/90 to-cyan-950/70 border border-amber-400/50 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-400" />
                  <h3 className="font-display font-bold text-base text-white">
                    {solvedCount === 5 ? 'GAUNTLET CLEARED!' : 'TIME EXPIRED!'}
                  </h3>
                </div>
                {isNewBest && (
                  <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-mono-num font-bold">
                    NEW HIGH SCORE!
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-lg bg-slate-950/60 p-2">
                  <div className="text-slate-400">Waves</div>
                  <div className="font-mono-num font-bold text-white">{solvedCount}/5</div>
                </div>
                <div className="rounded-lg bg-slate-950/60 p-2">
                  <div className="text-slate-400">Accuracy</div>
                  <div className="font-mono-num font-bold text-cyan-300">{accuracyPct}%</div>
                </div>
                <div className="rounded-lg bg-slate-950/60 p-2">
                  <div className="text-slate-400">Time Left</div>
                  <div className="font-mono-num font-bold text-emerald-300">
                    {formatClock(secondsLeft)}
                  </div>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => startGauntlet(seedOffset)}
                  className="flex-1 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Retry Today’s Blitz
                </button>
                <button
                  type="button"
                  onClick={() => startGauntlet(seedOffset + 1)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-display font-bold text-xs cursor-pointer"
                >
                  Shuffle New Deck
                </button>
              </div>
            </div>
          )}

          {phase === 'ready' && (
            <div className="rounded-xl bg-slate-900/75 border border-slate-800 p-4 text-xs text-slate-300 space-y-2">
              <div className="font-mono-num font-bold text-cyan-300 uppercase">Blitz Protocol Rules</div>
              <ul className="space-y-1 text-slate-400 list-disc pl-4">
                <li>5 escalating puzzles: Tier 1 → Tier 5.</li>
                <li>Consecutive solves boost your streak bonus.</li>
                <li>Wrong move triggers instant -5s clock penalty.</li>
                <li>Finish all 5 waves fast for massive time-left bonus points!</li>
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
