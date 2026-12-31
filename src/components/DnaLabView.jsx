import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  Activity,
  Crosshair,
  Download,
  Flame,
  Image as ImageIcon,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { DNA_CATEGORIES, MISSIONS } from '../data/campaignData';
import { getNemesisCategory } from '../utils/storage';
import {
  computeStrategyAxes,
  estimateProtocolElo,
  renderRankCardToCanvas,
} from '../utils/rankCardGenerator';
import { ChessBoard } from './ChessBoard';
import { soundEngine } from '../utils/soundEngine';
import { computeXRayAnalysis } from '../engine/chessAnalytics';

function StrategyRadarSvg({ axes }) {
  const cx = 140;
  const cy = 140;
  const maxR = 92;
  const n = axes.length;

  const points = axes.map((item, idx) => {
    const angle = (Math.PI * 2 * idx) / n - Math.PI / 2;
    const ratio = Math.max(0.18, Math.min(1, item.score / 100));
    return {
      ...item,
      x: cx + Math.cos(angle) * maxR * ratio,
      y: cy + Math.sin(angle) * maxR * ratio,
      lx: cx + Math.cos(angle) * (maxR + 26),
      ly: cy + Math.sin(angle) * (maxR + 20),
    };
  });

  const polyPoints = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  return (
    <svg viewBox="0 0 280 280" className="w-full max-w-[290px] mx-auto overflow-visible">
      {[0.25, 0.5, 0.75, 1].map((ring) => {
        const rPoints = axes
          .map((_, idx) => {
            const angle = (Math.PI * 2 * idx) / n - Math.PI / 2;
            return `${(cx + Math.cos(angle) * maxR * ring).toFixed(1)},${(
              cy +
              Math.sin(angle) * maxR * ring
            ).toFixed(1)}`;
          })
          .join(' ');
        return (
          <polygon
            key={ring}
            points={rPoints}
            fill="none"
            stroke="rgba(148,163,184,0.18)"
            strokeWidth="1"
          />
        );
      })}

      {points.map((_, idx) => (
        <line
          key={`s-axis-${idx}`}
          x1={cx}
          y1={cy}
          x2={cx + Math.cos((Math.PI * 2 * idx) / n - Math.PI / 2) * maxR}
          y2={cy + Math.sin((Math.PI * 2 * idx) / n - Math.PI / 2) * maxR}
          stroke="rgba(148,163,184,0.2)"
          strokeWidth="1"
        />
      ))}

      <polygon
        points={polyPoints}
        fill="rgba(52, 211, 153, 0.22)"
        stroke="#34d399"
        strokeWidth="2.2"
      />

      {points.map((p) => (
        <g key={p.axis}>
          <circle cx={p.x} cy={p.y} r="4" fill="#34d399" stroke="#0f172a" strokeWidth="1.5" />
          <text
            x={p.lx}
            y={p.ly}
            textAnchor="middle"
            dominantBaseline="middle"
            fill="#cbd5e1"
            fontSize="8.8"
            fontWeight="700"
          >
            {p.axis} ({p.score})
          </text>
        </g>
      ))}
    </svg>
  );
}

function RadarChart({ dna }) {
  const cx = 140;
  const cy = 140;
  const maxR = 96;
  const n = DNA_CATEGORIES.length;

  const points = DNA_CATEGORIES.map((cat, idx) => {
    const angle = (Math.PI * 2 * idx) / n - Math.PI / 2;
    const entry = dna[cat] || { mastery: 50, mistakes: 0 };
    const ratio = Math.max(0.18, Math.min(1, entry.mastery / 100));
    const x = cx + Math.cos(angle) * maxR * ratio;
    const y = cy + Math.sin(angle) * maxR * ratio;
    const lx = cx + Math.cos(angle) * (maxR + 24);
    const ly = cy + Math.sin(angle) * (maxR + 20);
    return { cat, x, y, lx, ly, mastery: entry.mastery, mistakes: entry.mistakes };
  });

  const polyPoints = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  return (
    <svg viewBox="0 0 280 280" className="w-full max-w-[290px] mx-auto overflow-visible">
      {[0.25, 0.5, 0.75, 1].map((ring) => {
        const rPoints = DNA_CATEGORIES.map((_, idx) => {
          const angle = (Math.PI * 2 * idx) / n - Math.PI / 2;
          return `${(cx + Math.cos(angle) * maxR * ring).toFixed(1)},${(
            cy +
            Math.sin(angle) * maxR * ring
          ).toFixed(1)}`;
        }).join(' ');
        return (
          <polygon
            key={ring}
            points={rPoints}
            fill="none"
            stroke="rgba(148,163,184,0.18)"
            strokeWidth="1"
          />
        );
      })}

      {points.map((p, idx) => (
        <line
          key={`axis-${idx}`}
          x1={cx}
          y1={cy}
          x2={cx + Math.cos((Math.PI * 2 * idx) / n - Math.PI / 2) * maxR}
          y2={cy + Math.sin((Math.PI * 2 * idx) / n - Math.PI / 2) * maxR}
          stroke="rgba(148,163,184,0.2)"
          strokeWidth="1"
        />
      ))}

      <polygon
        points={polyPoints}
        fill="rgba(34, 211, 238, 0.22)"
        stroke="#22d3ee"
        strokeWidth="2.2"
      />

      {points.map((p) => (
        <g key={p.cat}>
          <circle
            cx={p.x}
            cy={p.y}
            r="4"
            fill={p.mistakes > 0 && p.mastery < 55 ? '#f43f5e' : '#22d3ee'}
            stroke="#0f172a"
            strokeWidth="1.5"
          />
          <text
            x={p.lx}
            y={p.ly}
            textAnchor="middle"
            dominantBaseline="middle"
            fill="#cbd5e1"
            fontSize="9"
            fontWeight="600"
          >
            {p.cat.split(' ')[0]}
          </text>
        </g>
      ))}
    </svg>
  );
}

export function DnaLabView({
  state,
  setState,
  boardTheme,
  xrayEnabled,
  onToggleXray,
  onAwardXp,
  onIncrementQuest,
}) {
  const nemesisCategory = useMemo(() => getNemesisCategory(state.dna), [state.dna]);
  const strategyAxes = useMemo(() => computeStrategyAxes(state), [state]);
  const protocolElo = useMemo(() => estimateProtocolElo(state), [state]);
  const [radarTab, setRadarTab] = useState('strategy'); // 'strategy' | 'blunder'
  const [cardModalOpen, setCardModalOpen] = useState(false);
  const canvasRef = useRef(null);
  const [drillCategory, setDrillCategory] = useState(nemesisCategory);
  const [drillIndex, setDrillIndex] = useState(0);

  const drillDeck = useMemo(() => {
    const matching = MISSIONS.filter((m) => m.dnaCategory === drillCategory);
    return matching.length ? matching : MISSIONS.slice(0, 4);
  }, [drillCategory]);

  const currentDrill = drillDeck[drillIndex % drillDeck.length];

  const [fen, setFen] = useState(currentDrill.fen);
  const [stepIndex, setStepIndex] = useState(0);
  const [lastMove, setLastMove] = useState(null);
  const [drillStatus, setDrillStatus] = useState('playing'); // 'playing' | 'rewinding' | 'cleared'
  const [drillMsg, setDrillMsg] = useState(null);
  const [callout, setCallout] = useState(null);
  const [shakeType, setShakeType] = useState(null);

  const loadDrill = (mission) => {
    setFen(mission.fen);
    setStepIndex(0);
    setLastMove(null);
    setDrillStatus('playing');
    setDrillMsg(null);
    setCallout(null);
    setShakeType(null);
  };

  useEffect(() => {
    loadDrill(currentDrill);
  }, [currentDrill.id]);

  const triggerShake = (type) => {
    setShakeType(type);
    setTimeout(() => setShakeType(null), 380);
  };

  const handleSelectCategory = (cat) => {
    setDrillCategory(cat);
    setDrillIndex(0);
    const first = MISSIONS.find((m) => m.dnaCategory === cat) || MISSIONS[0];
    loadDrill(first);
  };

  const handleMoveAttempt = ({ from, to, promotion }) => {
    if (drillStatus !== 'playing') return;
    const chess = new Chess(fen);
    const expected = currentDrill.solution[stepIndex];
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
      moveObj.san.replace(/[+#]/g, '') === expected.move.replace(/[+#]/g, '') ||
      playedUci === expectedUci;

    if (ok) {
      const nextFen = chess.fen();
      setFen(nextFen);
      setLastMove({ from: moveObj.from, to: moveObj.to });
      if (chess.isCheck()) {
        soundEngine.playCheck();
        triggerShake('light');
      } else if (moveObj.captured) {
        soundEngine.playCapture();
        triggerShake('light');
      } else {
        soundEngine.playMove();
      }

      if (expected.reply) {
        setTimeout(() => {
          const rChess = new Chess(nextFen);
          const rep = rChess.move(expected.reply);
          if (rep) {
            setFen(rChess.fen());
            setLastMove({ from: rep.from, to: rep.to });
          }
          setStepIndex((s) => s + 1);
        }, 420);
      } else {
        setDrillStatus('cleared');
        soundEngine.playCombo(3);
        setCallout({ id: Date.now(), text: 'DNA UPGRADED!', tone: 'cyan' });
        setDrillMsg({
          tone: 'good',
          text: `${expected.feedback} (${currentDrill.takeaway})`,
        });

        // Spaced-repetition mastery boost in localStorage
        setState((prev) => {
          const entry = prev.dna[drillCategory] || { mistakes: 0, drilled: 0, mastery: 50 };
          return {
            ...prev,
            dna: {
              ...prev.dna,
              [drillCategory]: {
                ...entry,
                drilled: entry.drilled + 1,
                mastery: Math.min(100, entry.mastery + 12),
                nextReviewAt: Date.now() + 1000 * 60 * 60 * 12,
              },
            },
          };
        });
        onAwardXp(65);
        onIncrementQuest('nemesisSolves');
      }
      return;
    }

    // Wrong move -> rewind cleanly
    const prevFen = fen;
    setFen(chess.fen());
    setDrillStatus('rewinding');
    soundEngine.playDefeat();
    triggerShake('heavy');
    setCallout({ id: Date.now(), text: 'BLUNDER CAUGHT', tone: 'danger' });
    setDrillMsg({
      tone: 'danger',
      text: `Watch out — ${moveObj.san} misses the ${drillCategory} pattern. Rewinding!`,
    });

    setTimeout(() => {
      soundEngine.playRewind();
      setFen(prevFen);
      setDrillStatus('playing');
    }, 1050);
  };

  const handleNextDrill = () => {
    const nextIdx = (drillIndex + 1) % drillDeck.length;
    setDrillIndex(nextIdx);
    loadDrill(drillDeck[nextIdx]);
  };

  useEffect(() => {
    if (cardModalOpen && canvasRef.current) {
      renderRankCardToCanvas(canvasRef.current, state);
    }
  }, [cardModalOpen, state]);

  const handleDownloadRankCard = () => {
    if (!canvasRef.current) return;
    renderRankCardToCanvas(canvasRef.current, state);
    const link = document.createElement('a');
    link.download = 'checkmate-protocol-rank-card.png';
    link.href = canvasRef.current.toDataURL('image/png');
    link.click();
  };

  const xray = useMemo(() => (xrayEnabled ? computeXRayAnalysis(fen) : null), [fen, xrayEnabled]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Strategy Radar, Rank Card Export & Blunder DNA Breakdown */}
      <div className="lg:col-span-5 space-y-4">
        <div className="glass-panel rounded-2xl p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-cyan-300" />
              <h2 className="font-display font-bold text-base text-white">Strategy & DNA Radar</h2>
            </div>
            <button
              type="button"
              onClick={() => setCardModalOpen(true)}
              className="px-2.5 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-xs font-semibold text-emerald-200 flex items-center gap-1.5 cursor-pointer"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Generate Rank Card</span>
            </button>
          </div>

          {/* Radar Mode Sub-Tabs */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-900/90 border border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => setRadarTab('strategy')}
              className={`py-1.5 rounded-lg font-semibold cursor-pointer ${
                radarTab === 'strategy' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
              }`}
            >
              6-Axis Strategy Radar
            </button>
            <button
              type="button"
              onClick={() => setRadarTab('blunder')}
              className={`py-1.5 rounded-lg font-semibold cursor-pointer ${
                radarTab === 'blunder' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300'
              }`}
            >
              Blunder DNA ({nemesisCategory.split(' ')[0]})
            </button>
          </div>

          {radarTab === 'strategy' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs px-1">
                <span className="text-slate-400 font-mono-num">EST. PROTOCOL ELO</span>
                <span className="px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/40 font-mono-num font-bold text-cyan-300">
                  {protocolElo} Elo
                </span>
              </div>
              <StrategyRadarSvg axes={strategyAxes} />
              <div className="grid grid-cols-2 gap-2">
                {strategyAxes.map((ax) => (
                  <div
                    key={ax.axis}
                    className="rounded-xl bg-slate-900/75 border border-slate-800 p-2.5 flex items-center justify-between text-xs"
                  >
                    <span className="font-semibold text-slate-200">{ax.axis}</span>
                    <span className="font-mono-num font-bold text-emerald-300">{ax.score}%</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <>
              <RadarChart dna={state.dna} />
              {/* Category DNA Cards */}
              <div className="space-y-2">
                {DNA_CATEGORIES.map((cat) => {
                  const info = state.dna[cat] || { mistakes: 0, drilled: 0, mastery: 50 };
                  const isNemesis = cat === nemesisCategory;
                  const active = cat === drillCategory;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => handleSelectCategory(cat)}
                      className={`w-full p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-cyan-500/15 border-cyan-400/70'
                          : 'bg-slate-900/70 border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-1.5 font-semibold text-white">
                          {isNemesis && <Flame className="w-3.5 h-3.5 text-rose-400" />}
                          <span>{cat}</span>
                        </div>
                        <div className="flex items-center gap-2 font-mono-num text-[11px]">
                          <span className="text-rose-300">{info.mistakes} slips</span>
                          <span className="text-cyan-300">{info.mastery}%</span>
                        </div>
                      </div>
                      <div className="mt-1.5 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${
                            info.mastery < 45 ? 'bg-rose-500' : 'bg-cyan-400'
                          }`}
                          style={{ width: `${info.mastery}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Right: Nemesis Spaced-Repetition Drill */}
      <div className="lg:col-span-7 space-y-3">
        <div className="glass-panel rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-rose-500/20 border border-rose-400/40 text-[11px] font-mono-num font-bold text-rose-200 flex items-center gap-1">
                <Crosshair className="w-3.5 h-3.5" /> NEMESIS DRILL
              </span>
              <span className="text-xs font-mono-num text-cyan-300">
                {drillCategory} · Rep {(drillIndex % drillDeck.length) + 1}/{drillDeck.length}
              </span>
            </div>
            <p className="text-sm font-medium text-slate-100 mt-1">{currentDrill.hook}</p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleXray}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                xrayEnabled
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                  : 'bg-slate-900/80 border-slate-700 text-slate-300'
              }`}
            >
              X-Ray
            </button>
            <button
              type="button"
              onClick={() => loadDrill(currentDrill)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900/80 border border-slate-700 text-xs font-semibold text-slate-300 cursor-pointer flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
          </div>
        </div>

        <div className="w-full max-w-[530px] mx-auto">
          <ChessBoard
            fen={fen}
            orientation={currentDrill.playerColor}
            themeId={boardTheme}
            interactive={drillStatus === 'playing'}
            allowedColor={currentDrill.playerColor}
            lastMove={lastMove}
            pulses={drillStatus === 'playing' ? currentDrill.introOverlays?.pulses || [] : []}
            arrows={drillStatus === 'playing' ? currentDrill.introOverlays?.arrows || [] : []}
            xray={xray}
            xrayEnabled={xrayEnabled}
            shakeType={shakeType}
            callout={callout}
            onMoveAttempt={handleMoveAttempt}
          />
        </div>

        {drillMsg && (
          <div
            className={`w-full max-w-[540px] mx-auto rounded-xl p-3.5 border flex items-center justify-between gap-3 ${
              drillMsg.tone === 'danger'
                ? 'bg-rose-950/60 border-rose-500/50 text-rose-100'
                : 'bg-emerald-950/55 border-emerald-500/45 text-emerald-100'
            }`}
          >
            <div className="flex items-start gap-2 text-sm">
              {drillMsg.tone === 'danger' ? (
                <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              ) : (
                <Sparkles className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              )}
              <span>{drillMsg.text}</span>
            </div>

            {drillStatus === 'cleared' && (
              <button
                type="button"
                onClick={handleNextDrill}
                className="shrink-0 px-3 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs flex items-center gap-1 cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Next Drill</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Shareable PNG Rank Card Modal */}
      {cardModalOpen && (
        <div className="fixed inset-0 z-[95] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="glass-panel w-full max-w-3xl rounded-2xl p-5 space-y-4 border border-cyan-400/40">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display font-bold text-lg text-white">
                  Shareable Protocol Rank Card
                </h3>
                <p className="text-xs text-slate-400">
                  Generated live from your Elo tier, streak, and 6-axis strategy radar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCardModalOpen(false)}
                aria-label="Close Rank Card modal"
                className="p-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl overflow-hidden border border-slate-700/70 bg-slate-950">
              <canvas ref={canvasRef} className="w-full h-auto block" />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={handleDownloadRankCard}
                className="px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-display font-bold text-sm flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download PNG Card</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
