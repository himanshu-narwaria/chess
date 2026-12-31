import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Eye,
  RotateCcw,
  Sparkles,
  Swords,
} from 'lucide-react';
import { MASTER_PLANS } from '../data/phase3Data';
import { ChessBoard } from './ChessBoard';
import { FloatingControlPill } from './FloatingControlPill';
import { InspectorSheet } from './InspectorSheet';
import { computeXRayAnalysis } from '../engine/chessAnalytics';
import { soundEngine } from '../utils/soundEngine';
import { broadcastEngine } from '../utils/broadcastEngine';

export function MasterPlanView({
  state,
  setState,
  boardTheme,
  xrayEnabled,
  onToggleXray,
  onAwardXp,
}) {
  const [selectedId, setSelectedId] = useState(MASTER_PLANS[0].id);
  const game = useMemo(
    () => MASTER_PLANS.find((g) => g.id === selectedId) || MASTER_PLANS[0],
    [selectedId]
  );

  const [step, setStep] = useState('guess'); // 'guess' | 'reason' | 'compare'
  const [fen, setFen] = useState(game.fen);
  const [playerMoveSan, setPlayerMoveSan] = useState(null);
  const [pickedOptionId, setPickedOptionId] = useState(null);
  const [compareOverlay, setCompareOverlay] = useState('both'); // 'both' | 'gm' | 'amateur'
  const [callout, setCallout] = useState(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);

  const loadGame = useCallback((g) => {
    setSelectedId(g.id);
    setStep('guess');
    setFen(g.fen);
    setPlayerMoveSan(null);
    setPickedOptionId(null);
    setCompareOverlay('both');
    setCallout(null);
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onReset = () => loadGame(game);
    const onHint = () => {
      if (step === 'compare') {
        const order = ['both', 'gm', 'amateur'];
        setCompareOverlay((prev) => order[(order.indexOf(prev) + 1) % order.length]);
      }
    };
    window.addEventListener('protocol:undo', onReset);
    window.addEventListener('protocol:reset', onReset);
    window.addEventListener('protocol:hint', onHint);
    return () => {
      window.removeEventListener('protocol:undo', onReset);
      window.removeEventListener('protocol:reset', onReset);
      window.removeEventListener('protocol:hint', onHint);
    };
  }, [game, loadGame, step]);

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
      setCallout({ id: Date.now(), text: 'GM Genius', tone: 'cyan' });
      broadcastEngine.announceBreakthrough(game.gmMove.headline);
    } else if (cleanSan === game.amateurMove.san.replace(/[+#]/g, '')) {
      soundEngine.playMove();
      setCallout({ id: Date.now(), text: 'Amateur Instinct', tone: 'amber' });
      broadcastEngine.announceBlunder('Tempting amateur instinct—wait until you see what the Grandmaster played!');
    } else {
      soundEngine.playMove();
      setCallout({ id: Date.now(), text: 'Candidate Logged', tone: 'cyan' });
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

  const arrows = useMemo(() => {
    if (step !== 'compare') return [];
    const list = [];
    if (compareOverlay === 'both' || compareOverlay === 'gm') {
      list.push({ from: game.gmMove.from, to: game.gmMove.to, color: 'emerald' });
    }
    if (compareOverlay === 'both' || compareOverlay === 'amateur') {
      list.push({ from: game.amateurMove.from, to: game.amateurMove.to, color: 'red' });
    }
    return list;
  }, [step, compareOverlay, game]);

  const savedScores = state.masterPlanStats?.scoresById || {};
  const foundGm = playerMoveSan === game.gmMove.san.replace(/[+#]/g, '');
  const pickedCorrectReason = game.reasoningOptions.find((o) => o.id === pickedOptionId)?.correct;
  const strategicScore =
    step === 'compare'
      ? (pickedCorrectReason ? 65 : 20) +
        (foundGm ? 35 : playerMoveSan === game.amateurMove.san ? 10 : 20)
      : null;

  const dockItems = [
    {
      id: 'replay',
      label: 'Replay',
      icon: RotateCcw,
      title: 'Replay turning point (R or Cmd/Ctrl+Z)',
      onClick: () => loadGame(game),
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
      id: 'classics',
      label: '3 Classic Games',
      icon: BookOpen,
      active: inspectorOpen,
      title: 'Open Historic Turning Points Inspector',
      onClick: () => setInspectorOpen(true),
    },
  ];

  return (
    <div className="max-w-[600px] mx-auto flex flex-col gap-3">
      {/* Compact Header + Segmented Turning Point Switcher */}
      <div className="matte-card rounded-[24px] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-mono-num">
              <span className="text-[var(--accent-text)] font-semibold">MASTER PLAN</span>
              <span className="text-[var(--text-muted)]">·</span>
              <span className="text-[var(--text-secondary)]">
                {game.playerColor === 'w' ? 'White to move' : 'Black to move'}
              </span>
            </div>
            <h2 className="font-display font-semibold text-lg text-[var(--text-primary)] truncate mt-0.5">
              {game.title}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] truncate">{game.players}</p>
          </div>

          <button
            type="button"
            onClick={() => setInspectorOpen(true)}
            className="min-h-[44px] px-3.5 rounded-full matte-inset hover:border-[var(--accent)] text-xs font-medium text-[var(--text-primary)] flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <BookOpen className="w-4 h-4 text-[var(--accent-text)]" />
            <span>Classics ({MASTER_PLANS.findIndex((x) => x.id === game.id) + 1}/3)</span>
          </button>
        </div>

        {/* 3 Turning Points Segmented Selector */}
        <div className="grid grid-cols-3 gap-1 matte-inset rounded-[16px] p-1">
          {MASTER_PLANS.map((g, idx) => {
            const active = g.id === game.id;
            const sc = savedScores[g.id];
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => loadGame(g)}
                className={`min-h-[44px] px-2 rounded-[12px] text-xs font-medium flex items-center justify-center gap-1 spring-transition transition-all cursor-pointer ${
                  active
                    ? 'bg-[var(--accent)] text-white shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="truncate">
                  {idx + 1}. {g.players.split(' ')[0]}
                </span>
                {sc && (
                  <CheckCircle2
                    className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-white' : 'text-[var(--success-text)]'}`}
                  />
                )}
              </button>
            );
          })}
        </div>

        <p className="text-sm text-[var(--text-primary)] leading-snug">{game.situation}</p>
      </div>

      {/* Hero Chessboard */}
      <div className="w-full max-w-[560px] mx-auto">
        <ChessBoard
          fen={fen}
          orientation={game.playerColor}
          themeId={boardTheme}
          interactive={step === 'guess'}
          allowedColor={game.playerColor}
          arrows={arrows}
          xray={xray}
          xrayEnabled={xrayEnabled}
          callout={callout}
          onMoveAttempt={handleMoveAttempt}
        />
      </div>

      {/* Floating Liquid Glass Dock */}
      <div className="flex justify-center">
        <FloatingControlPill items={dockItems} />
      </div>

      {/* Step 2: Strategic Reasoning Check */}
      {step === 'reason' && (
        <div className="matte-card rounded-[24px] p-4 space-y-3 animate-modal-pop">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-mono-num uppercase tracking-wide text-[var(--warning-text)] font-semibold">
              Step 2 · Strategic Reasoning Check
            </span>
            <span className="px-2.5 py-0.5 rounded-full matte-inset text-xs font-mono-num text-[var(--accent-text)] font-medium">
              Played: {playerMoveSan}
            </span>
          </div>
          <p className="text-sm font-medium text-[var(--text-primary)]">{game.reasoningQuestion}</p>
          <div className="space-y-2">
            {game.reasoningOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectReasoning(opt)}
                className="w-full min-h-[44px] p-3.5 rounded-[14px] matte-inset hover:border-[var(--accent)] text-left text-xs sm:text-sm text-[var(--text-primary)] spring-transition transition-all cursor-pointer"
              >
                {opt.text}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Step 3: Side-by-Side GM vs Amateur Plan Comparison */}
      {step === 'compare' && (
        <div className="matte-card rounded-[24px] p-4 space-y-3 animate-modal-pop">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 text-xs font-mono-num font-semibold text-[var(--success-text)]">
              <Award className="w-4 h-4 text-[var(--warning-text)]" />
              <span>STRATEGIC REASONING SCORE: {strategicScore}/100</span>
            </div>
            <span className="text-xs font-mono-num text-[var(--text-secondary)]">
              Your move: {playerMoveSan}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1 matte-inset rounded-[14px] p-1 text-xs">
            {[
              { id: 'both', label: 'Compare Both' },
              { id: 'gm', label: `GM: ${game.gmMove.san}` },
              { id: 'amateur', label: `Amateur: ${game.amateurMove.san}` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCompareOverlay(tab.id)}
                className={`min-h-[44px] px-2 rounded-[10px] font-mono-num font-medium spring-transition transition-all cursor-pointer ${
                  compareOverlay === tab.id
                    ? 'bg-[var(--accent)] text-white shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="rounded-[16px] bg-[var(--success-tint)] border border-[var(--success-border)] p-3.5 space-y-1">
            <div className="text-xs font-mono-num font-semibold text-[var(--success-text)] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> GRANDMASTER PLAN ({game.gmMove.san})
            </div>
            <p className="text-xs sm:text-sm text-[var(--text-primary)] leading-snug">
              {game.gmMove.headline}
            </p>
          </div>

          <div className="rounded-[16px] bg-[var(--danger-tint)] border border-[var(--danger-border)] p-3.5 space-y-1">
            <div className="text-xs font-mono-num font-semibold text-[var(--danger-text)] flex items-center gap-1.5">
              <Swords className="w-3.5 h-3.5" /> TEMPTING AMATEUR MOVE ({game.amateurMove.san})
            </div>
            <p className="text-xs sm:text-sm text-[var(--text-primary)] leading-snug">
              {game.amateurMove.headline}
            </p>
          </div>
        </div>
      )}

      {/* Slide-Over Classics Inspector */}
      <InspectorSheet
        isOpen={inspectorOpen}
        onClose={() => setInspectorOpen(false)}
        title="Historic Turning Points"
        subtitle="Compare natural amateur instincts against Grandmaster planning."
        badge={`${Object.keys(savedScores).length}/3 Scored`}
      >
        <div className="space-y-2">
          {MASTER_PLANS.map((g, idx) => {
            const active = g.id === game.id;
            const sc = savedScores[g.id];
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  loadGame(g);
                  setInspectorOpen(false);
                }}
                className={`w-full min-h-[44px] p-3.5 rounded-[16px] border text-left flex items-center justify-between gap-3 transition-all cursor-pointer ${
                  active
                    ? 'bg-[var(--accent-tint)] border-[var(--accent-border)]'
                    : 'matte-card hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-display font-semibold text-[var(--text-primary)] truncate">
                    {idx + 1}. {g.title}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] truncate">{g.players}</div>
                </div>
                {sc ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-[var(--success-tint)] text-[var(--success-text)] font-mono-num text-xs font-semibold shrink-0 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> {sc}/100
                  </span>
                ) : (
                  <span className="text-xs font-mono-num text-[var(--text-muted)] shrink-0">Play</span>
                )}
              </button>
            );
          })}
        </div>
      </InspectorSheet>
    </div>
  );
}
