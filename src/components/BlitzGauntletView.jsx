import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { RotateCcw, Shuffle } from 'lucide-react';
import { MISSIONS } from '../data/campaignData';
import { ChessBoard } from './ChessBoard';
import { MenuRow, Message, PlayShell, ResultPanel } from './PlayShell';
import { SetupScreen } from './SetupScreen';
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
  const bestScore = state.blitzStats.bestScore;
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
  }, [seedOffset]);

  // Global reset shortcut 'R'
  useEffect(() => {
    const onReset = () => phase === 'finished' && startGauntlet(seedOffset);
    window.addEventListener('protocol:reset', onReset);
    return () => window.removeEventListener('protocol:reset', onReset);
  }, [startGauntlet, seedOffset, phase]);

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
    const isAltMate = chess.isCheckmate();
    const ok =
      isAltMate ||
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

      if (expected.reply && !isAltMate) {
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
      setCallout({ id: Date.now(), text: `+${tierPoints}`, tone: 'cyan' });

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
    setStatusNote({ tone: 'danger', text: `${moveObj.san} isn’t it. Five seconds lost.` });

    timersRef.current.push(
      setTimeout(() => {
        if (sessionRef.current !== sid || finishedRef.current) return;
        soundEngine.playRewind();
        setFen(prevFen);
      }, 650)
    );
  };

  if (phase === 'ready') {
    return (
      <SetupScreen
        title="Blitz"
        heading="Five puzzles, three minutes"
        detail="They get harder as you go. A wrong move costs five seconds, and time left over is worth points."
        action={{ label: 'Start the clock', onClick: () => startGauntlet(seedOffset) }}
      >
        {bestScore > 0 && (
          <p className="text-[15px] text-[var(--text-secondary)]">
            Your best: <span className="font-semibold text-[var(--text-primary)] font-mono-num">{bestScore}</span>
          </p>
        )}
      </SetupScreen>
    );
  }

  const lowTime = secondsLeft <= 20 && phase === 'running';

  return (
    <PlayShell
      title={`Puzzle ${Math.min(roundIdx + 1, deck.length)} of ${deck.length}`}
      detail={`${score} points`}
      top={
        <div className="flex items-center justify-between gap-4">
          <p className="play-prompt">{mission.hook}</p>
          <span
            role="timer"
            className={`font-mono-num font-display text-3xl font-semibold shrink-0 ${
              lowTime ? 'text-[var(--danger-text)]' : 'text-[var(--text-primary)]'
            }`}
          >
            {formatClock(secondsLeft)}
          </span>
        </div>
      }
      board={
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
      }
      message={
        statusNote ? (
          <Message tone={statusNote.tone}>{statusNote.text}</Message>
        ) : (
          <Message>{mission.playerColor === 'w' ? 'White to move' : 'Black to move'}</Message>
        )
      }
      panel={
        phase === 'finished' && (
          <ResultPanel
            title={isNewBest ? `New best: ${score}` : `${score} points`}
            detail={
              solvedCount === deck.length
                ? `All five solved with ${formatClock(secondsLeft)} left`
                : `${solvedCount} of ${deck.length} solved, ${mistakes} wrong move${mistakes === 1 ? '' : 's'}`
            }
            actions={[
              { label: 'Try again', onClick: () => startGauntlet(seedOffset) },
              { label: 'New puzzles', onClick: () => startGauntlet(seedOffset + 1) },
            ]}
          />
        )
      }
      menu={(close) => (
        <>
          <MenuRow
            icon={RotateCcw}
            label="Restart"
            onClick={() => {
              close();
              startGauntlet(seedOffset);
            }}
          />
          <MenuRow
            icon={Shuffle}
            label="New puzzles"
            onClick={() => {
              close();
              startGauntlet(seedOffset + 1);
            }}
          />
        </>
      )}
    />
  );
}
