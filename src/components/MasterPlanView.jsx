import React, { useMemo, useState } from 'react';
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

  const loadGame = (g) => {
    setSelectedId(g.id);
    setStep('guess');
    setFen(g.fen);
    setPlayerMoveSan(null);
    setPickedOptionId(null);
    setCompareOverlay('both');
    setCallout(null);
  };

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
      setCallout({ id: Date.now(), text: 'GM GENIUS!', tone: 'cyan' });
      broadcastEngine.announceBreakthrough(game.gmMove.headline);
    } else if (cleanSan === game.amateurMove.san.replace(/[+#]/g, '')) {
      soundEngine.playMove();
      setCallout({ id: Date.now(), text: 'AMATEUR BAIT!', tone: 'amber' });
      broadcastEngine.announceBlunder('Tempting amateur instinct—wait until you see what the Grandmaster played!');
    } else {
      soundEngine.playMove();
      setCallout({ id: Date.now(), text: 'CANDIDATE LOGGED', tone: 'cyan' });
    }
  };

  const handleSelectReasoning = (opt) => {
    if (step !== 'reason') return;
    setPickedOptionId(opt.id);
    setStep('compare');

    // Reset board back to critical turning point so comparison arrows align cleanly!
    setFen(game.fen);

    const foundGmMove = playerMoveSan === game.gmMove.san.replace(/[+#]/g, '');
    const score = (opt.correct ? 65 : 20) + (foundGmMove ? 35 : playerMoveSan === game.amateurMove.san ? 10 : 20);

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

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Classic Game Turning Point Board */}
      <div className="lg:col-span-7 flex flex-col gap-3">
        <div className="glass-panel rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-indigo-500/20 border border-indigo-400/40 text-[11px] font-mono-num font-bold text-indigo-200 flex items-center gap-1">
                <BookOpen className="w-3.5 h-3.5" /> GUESS THE MASTER’S PLAN
              </span>
              <span className="text-xs text-slate-400">
                {game.playerColor === 'w' ? 'White to move' : 'Black to move'}
              </span>
            </div>
            <h2 className="text-lg font-display font-bold text-white mt-0.5">{game.title}</h2>
            <p className="text-xs text-slate-400">{game.players}</p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleXray}
              className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                xrayEnabled
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                  : 'bg-slate-900/80 border-slate-700 text-slate-300'
              }`}
            >
              <Eye className="w-3.5 h-3.5" /> X-Ray
            </button>
            <button
              type="button"
              onClick={() => loadGame(game)}
              className="px-2.5 py-1.5 rounded-xl bg-slate-900/80 border border-slate-700 text-xs font-semibold text-slate-300 flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Replay
            </button>
          </div>
        </div>

        <div className="w-full max-w-[530px] mx-auto">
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
      </div>

      {/* Right: Classic Game Selector + Strategic Reasoning */}
      <div className="lg:col-span-5 space-y-4">
        {/* 3 Curated Classic Games */}
        <div className="glass-panel rounded-2xl p-4 space-y-2.5">
          <h3 className="font-display font-bold text-sm text-white">
            3 Historic Turning Points
          </h3>
          <div className="space-y-2">
            {MASTER_PLANS.map((g, idx) => {
              const active = g.id === game.id;
              const sc = savedScores[g.id];
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => loadGame(g)}
                  className={`w-full p-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition-all cursor-pointer ${
                    active
                      ? 'bg-indigo-500/18 border-indigo-400 text-white'
                      : 'bg-slate-900/75 border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-display font-bold truncate">
                      {idx + 1}. {g.title}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">{g.players}</div>
                  </div>
                  {sc ? (
                    <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono-num text-[11px] font-bold shrink-0 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> {sc}/100
                    </span>
                  ) : (
                    <span className="text-[11px] font-mono-num text-slate-500 shrink-0">Play</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Step Card */}
        <div className="glass-panel rounded-2xl p-4 space-y-3">
          {step === 'guess' && (
            <>
              <div className="text-[11px] font-mono-num uppercase tracking-wider text-cyan-300 font-bold">
                Step 1 · Play Your Plan on the Board
              </div>
              <p className="text-sm text-slate-100 leading-snug">{game.situation}</p>
            </>
          )}

          {step === 'reason' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono-num uppercase tracking-wider text-amber-300 font-bold">
                  Step 2 · Strategic Reasoning Check
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-800 text-xs font-mono-num text-cyan-200">
                  You played: {playerMoveSan}
                </span>
              </div>
              <p className="text-sm font-semibold text-white">{game.reasoningQuestion}</p>
              <div className="space-y-2">
                {game.reasoningOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectReasoning(opt)}
                    className="w-full p-3 rounded-xl bg-slate-900/85 hover:bg-indigo-500/20 border border-slate-700 hover:border-indigo-400 text-left text-xs text-slate-100 transition-all cursor-pointer"
                  >
                    {opt.text}
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 'compare' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-mono-num font-bold text-emerald-300">
                  <Award className="w-4 h-4 text-amber-300" />
                  <span>STRATEGIC REASONING SCORE: {strategicScore}/100</span>
                </div>
                <span className="text-[11px] font-mono-num text-slate-400">
                  Your move: {playerMoveSan}
                </span>
              </div>

              {/* Arrow Toggle Pills */}
              <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                {[
                  { id: 'both', label: 'Compare Both' },
                  { id: 'gm', label: `GM: ${game.gmMove.san}` },
                  { id: 'amateur', label: `Amateur: ${game.amateurMove.san}` },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCompareOverlay(tab.id)}
                    className={`py-1.5 px-2 rounded-lg font-mono-num font-bold border cursor-pointer ${
                      compareOverlay === tab.id
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                        : 'bg-slate-900 border-slate-800 text-slate-400'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Side-by-Side Explanation */}
              <div className="rounded-xl bg-emerald-950/45 border border-emerald-400/40 p-3 space-y-1">
                <div className="text-xs font-mono-num font-bold text-emerald-300 flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" /> GRANDMASTER PLAN ({game.gmMove.san}!)
                </div>
                <p className="text-xs text-emerald-100 leading-snug">{game.gmMove.headline}</p>
              </div>

              <div className="rounded-xl bg-rose-950/45 border border-rose-400/40 p-3 space-y-1">
                <div className="text-xs font-mono-num font-bold text-rose-300 flex items-center gap-1">
                  <Swords className="w-3.5 h-3.5" /> TEMPTING AMATEUR MOVE ({game.amateurMove.san})
                </div>
                <p className="text-xs text-rose-100 leading-snug">{game.amateurMove.headline}</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
