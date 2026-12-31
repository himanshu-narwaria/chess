import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import { MASTER_PLANS } from '../data/phase3Data';
import { ChessBoard } from './ChessBoard';
import { Message, PlayShell, ResultPanel } from './PlayShell';
import { PickList, SetupScreen } from './SetupScreen';
import { computeXRayAnalysis } from '../engine/chessAnalytics';
import { soundEngine } from '../utils/soundEngine';
import { broadcastEngine } from '../utils/broadcastEngine';

export function MasterPicker({ state, onPick }) {
  const scores = state.masterPlanStats.scoresById;
  return (
    <SetupScreen
      title="Master games"
      heading="Choose a game"
      detail="You get the position. Find the move, then say why it works."
    >
      <PickList
        onPick={onPick}
        items={MASTER_PLANS.map((g) => ({
          id: g.id,
          title: g.title,
          detail: g.players,
          done: scores[g.id] ? `${scores[g.id]}/100` : null,
        }))}
      />
    </SetupScreen>
  );
}

export function MasterPlanView({ game, setState, boardTheme, xrayEnabled, onAwardXp, onBack }) {
  const [step, setStep] = useState('guess'); // 'guess' | 'reason' | 'compare'
  const [fen, setFen] = useState(game.fen);
  const [playerMoveSan, setPlayerMoveSan] = useState(null);
  const [pickedOptionId, setPickedOptionId] = useState(null);

  const restart = useCallback(() => {
    setStep('guess');
    setFen(game.fen);
    setPlayerMoveSan(null);
    setPickedOptionId(null);
  }, [game]);

  useEffect(() => {
    window.addEventListener('protocol:undo', restart);
    window.addEventListener('protocol:reset', restart);
    return () => {
      window.removeEventListener('protocol:undo', restart);
      window.removeEventListener('protocol:reset', restart);
    };
  }, [restart]);

  const handleMoveAttempt = ({ from, to, promotion }) => {
    if (step !== 'guess') return;
    const chess = new Chess(game.fen);
    let moveObj;
    try {
      moveObj = chess.move({ from, to, promotion });
    } catch {
      return;
    }
    if (!moveObj) return;

    const cleanSan = moveObj.san.replace(/[+#]/g, '');
    setFen(chess.fen());
    setPlayerMoveSan(cleanSan);
    setStep('reason');

    if (cleanSan === game.gmMove.san.replace(/[+#]/g, '')) {
      soundEngine.playCombo(3);
      broadcastEngine.announceBreakthrough(game.gmMove.headline);
    } else if (cleanSan === game.amateurMove.san.replace(/[+#]/g, '')) {
      soundEngine.playMove();
      broadcastEngine.announceBlunder('Tempting amateur instinct—wait until you see what the Grandmaster played!');
    } else {
      soundEngine.playMove();
    }
  };

  const handleSelectReasoning = (opt) => {
    if (step !== 'reason') return;
    setPickedOptionId(opt.id);
    setStep('compare');
    setFen(game.fen);

    const foundGmMove = playerMoveSan === game.gmMove.san.replace(/[+#]/g, '');
    const score =
      (opt.correct ? 65 : 20) +
      (foundGmMove ? 35 : playerMoveSan === game.amateurMove.san ? 10 : 20);

    if (opt.correct) {
      soundEngine.playVictory();
      broadcastEngine.announceBreakthrough('Strategic plan nailed!');
    } else {
      soundEngine.playHint();
    }

    onAwardXp(Math.round(score * 1.1));
    setState((prev) => {
      const prevCompleted = prev.masterPlanStats?.completed || [];
      const nextCompleted = prevCompleted.includes(game.id) ? prevCompleted : [...prevCompleted, game.id];
      const nextScores = {
        ...(prev.masterPlanStats?.scoresById || {}),
        [game.id]: Math.max(prev.masterPlanStats?.scoresById?.[game.id] || 0, score),
      };
      const vals = Object.values(nextScores);
      const avg = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0;

      return {
        ...prev,
        masterPlanStats: {
          completed: nextCompleted,
          scoresById: nextScores,
          bestAvgScore: Math.max(prev.masterPlanStats?.bestAvgScore || 0, avg),
        },
      };
    });
  };

  const xray = useMemo(() => (xrayEnabled ? computeXRayAnalysis(fen) : null), [fen, xrayEnabled]);

  const arrows = useMemo(
    () =>
      step === 'compare'
        ? [
            { from: game.gmMove.from, to: game.gmMove.to, color: 'emerald' },
            { from: game.amateurMove.from, to: game.amateurMove.to, color: 'red' },
          ]
        : [],
    [step, game]
  );

  const foundGm = playerMoveSan === game.gmMove.san.replace(/[+#]/g, '');
  const pickedCorrectReason = game.reasoningOptions.find((o) => o.id === pickedOptionId)?.correct;
  const strategicScore =
    step === 'compare'
      ? (pickedCorrectReason ? 65 : 20) +
        (foundGm ? 35 : playerMoveSan === game.amateurMove.san ? 10 : 20)
      : null;

  return (
    <PlayShell
      title={game.title}
      detail={game.players.split(' · ')[1]}
      onBack={onBack}
      top={<p className="play-prompt">{step === 'reason' ? game.reasoningQuestion : game.situation}</p>}
      board={
        <ChessBoard
          fen={fen}
          orientation={game.playerColor}
          themeId={boardTheme}
          interactive={step === 'guess'}
          allowedColor={game.playerColor}
          arrows={arrows}
          xray={xray}
          xrayEnabled={xrayEnabled}
          onMoveAttempt={handleMoveAttempt}
        />
      }
      message={<Message>{game.playerColor === 'w' ? 'White to move' : 'Black to move'}</Message>}
      sidePanel={step !== 'guess'}
      panel={
        step === 'reason' ? (
          <div className="flex-1 space-y-2">
            <p className="text-sm text-[var(--text-secondary)]">
              {foundGm
                ? `You found ${game.gmMove.san}. Why does it work?`
                : `You played ${playerMoveSan}. The game went ${game.gmMove.san}. Why?`}
            </p>
            <div className="menu-group">
              {game.reasoningOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectReasoning(opt)}
                  className="menu-row text-sm text-[var(--text-primary)]"
                >
                  {opt.text}
                </button>
              ))}
            </div>
          </div>
        ) : step === 'compare' ? (
          <div className="flex-1 space-y-3">
            <ResultPanel
              title={`${strategicScore} out of 100`}
              detail={
                foundGm
                  ? `You found ${game.gmMove.san}, the move played in the game.`
                  : `You played ${playerMoveSan}. The move played was ${game.gmMove.san}.`
              }
              actions={[
                { label: 'More games', onClick: onBack },
                { label: 'Try again', onClick: restart },
              ]}
            />
            <dl className="menu-group text-sm">
              {[
                { move: game.gmMove, color: '#30D158', label: 'Green arrow' },
                { move: game.amateurMove, color: '#FF453A', label: 'Red arrow' },
              ].map(({ move, color, label }) => (
                <div key={label} className="flex gap-3 px-4 py-3 border-b last:border-0 border-[var(--border-hairline)]">
                  <span
                    role="img"
                    aria-label={label}
                    className="mt-1.5 w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: color }}
                  />
                  <div>
                    <dt className="font-semibold text-[var(--text-primary)]">{move.san}</dt>
                    <dd className="text-[var(--text-secondary)]">{move.headline}</dd>
                  </div>
                </div>
              ))}
            </dl>
          </div>
        ) : null
      }
    />
  );
}
