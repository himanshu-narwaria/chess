import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  Activity,
  Crosshair,
  Download,
  Eye,
  Flame,
  Image as ImageIcon,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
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
import { FloatingControlPill } from './FloatingControlPill';
import { InspectorSheet } from './InspectorSheet';
import { soundEngine } from '../utils/soundEngine';
import { computeXRayAnalysis } from '../engine/chessAnalytics';

function StrategyRadarSvg({ axes }) {
  const cx = 140;
  const cy = 140;
  const maxR = 90;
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
            stroke="var(--border-strong)"
            strokeOpacity="0.45"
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
          stroke="var(--border-strong)"
          strokeOpacity="0.45"
          strokeWidth="1"
        />
      ))}

      <polygon
        points={polyPoints}
        fill="rgba(48, 209, 88, 0.18)"
        stroke="#30D158"
        strokeWidth="2"
      />

      {points.map((p) => (
        <g key={p.axis}>
          <circle cx={p.x} cy={p.y} r="3.8" fill="#30D158" stroke="var(--surface)" strokeWidth="1.5" />
          <text
            x={p.lx}
            y={p.ly}
            textAnchor="middle"
            dominantBaseline="middle"
            fill="var(--text-secondary)"
            fontSize="8.8"
            fontWeight="600"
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
  const maxR = 92;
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
            stroke="var(--border-strong)"
            strokeOpacity="0.45"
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
          stroke="var(--border-strong)"
          strokeOpacity="0.45"
          strokeWidth="1"
        />
      ))}

      <polygon
        points={polyPoints}
        fill="rgba(10, 132, 255, 0.18)"
        stroke="#0A84FF"
        strokeWidth="2"
      />

      {points.map((p) => (
        <g key={p.cat}>
          <circle
            cx={p.x}
            cy={p.y}
            r="3.8"
            fill={p.mistakes > 0 && p.mastery < 55 ? '#FF453A' : '#0A84FF'}
            stroke="var(--surface)"
            strokeWidth="1.5"
          />
          <text
            x={p.lx}
            y={p.ly}
            textAnchor="middle"
            dominantBaseline="middle"
            fill="var(--text-secondary)"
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
  const [radarTab, setRadarTab] = useState('strategy'); // 'strategy' | 'blunder' | 'drill'
  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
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
  const timersRef = useRef([]);
  const sessionRef = useRef(0);

  const clearTimers = () => {
    for (const t of timersRef.current) clearTimeout(t);
    timersRef.current = [];
  };

  useEffect(() => clearTimers, []);

  const loadDrill = useCallback((mission) => {
    clearTimers();
    sessionRef.current += 1;
    setFen(mission.fen);
    setStepIndex(0);
    setLastMove(null);
    setDrillStatus('playing');
    setDrillMsg(null);
    setCallout(null);
    setShakeType(null);
  }, []);

  useEffect(() => {
    loadDrill(currentDrill);
  }, [currentDrill, loadDrill]);

  // Global reset shortcuts while on DNA view
  useEffect(() => {
    const onReset = () => loadDrill(currentDrill);
    window.addEventListener('protocol:undo', onReset);
    window.addEventListener('protocol:reset', onReset);
    return () => {
      window.removeEventListener('protocol:undo', onReset);
      window.removeEventListener('protocol:reset', onReset);
    };
  }, [currentDrill, loadDrill]);

  useEffect(() => {
    if (!cardModalOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setCardModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cardModalOpen]);

  const triggerShake = (type) => {
    setShakeType(type);
    timersRef.current.push(setTimeout(() => setShakeType(null), 320));
  };

  const handleSelectCategory = (cat, jumpToDrill = false) => {
    setDrillCategory(cat);
    setDrillIndex(0);
    const first = MISSIONS.find((m) => m.dnaCategory === cat) || MISSIONS[0];
    loadDrill(first);
    if (jumpToDrill) {
      setRadarTab('drill');
      setInspectorOpen(false);
    }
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

    const sid = sessionRef.current;
    const playedUci = `${moveObj.from}${moveObj.to}${moveObj.promotion || ''}`;
    const expectedUci = `${expected.from}${expected.to}${expected.promotion || ''}`;
    const isAltMate = chess.isCheckmate();
    const ok =
      isAltMate ||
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

      if (expected.reply && !isAltMate) {
        timersRef.current.push(
          setTimeout(() => {
            if (sessionRef.current !== sid) return;
            const rChess = new Chess(nextFen);
            const rep = rChess.move(expected.reply);
            if (rep) {
              setFen(rChess.fen());
              setLastMove({ from: rep.from, to: rep.to });
            }
            setStepIndex((s) => s + 1);
          }, 420)
        );
      } else {
        setDrillStatus('cleared');
        soundEngine.playCombo(3);
        setCallout({ id: Date.now(), text: 'DNA Upgraded', tone: 'cyan' });
        setDrillMsg({
          tone: 'good',
          text: isAltMate
            ? `${moveObj.san} delivers checkmate! (${currentDrill.takeaway})`
            : `${expected.feedback} (${currentDrill.takeaway})`,
        });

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

    const prevFen = fen;
    setFen(chess.fen());
    setDrillStatus('rewinding');
    soundEngine.playDefeat();
    triggerShake('heavy');
    setCallout({ id: Date.now(), text: 'Blunder Caught', tone: 'danger' });
    setDrillMsg({
      tone: 'danger',
      text: `${moveObj.san} misses the ${drillCategory} pattern. Rewinding.`,
    });

    timersRef.current.push(
      setTimeout(() => {
        if (sessionRef.current !== sid) return;
        soundEngine.playRewind();
        setFen(prevFen);
        setDrillStatus('playing');
      }, 1050)
    );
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

  const drillDockItems = [
    {
      id: 'reset',
      label: 'Reset',
      icon: RotateCcw,
      title: 'Reset drill (R or Cmd/Ctrl+Z)',
      onClick: () => loadDrill(currentDrill),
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
      id: 'categories',
      label: 'Focus Area',
      icon: SlidersHorizontal,
      active: inspectorOpen,
      title: 'Choose DNA Category to Drill',
      onClick: () => setInspectorOpen(true),
    },
  ];

  return (
    <div className="max-w-[600px] mx-auto flex flex-col gap-3">
      {/* Unified Header + Segmented Pill */}
      <div className="matte-card rounded-[24px] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-full bg-[var(--accent-tint)] text-[var(--accent-text)] flex items-center justify-center shrink-0">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-semibold text-base sm:text-lg text-[var(--text-primary)]">
                Strategy & DNA Lab
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Est. Protocol Elo:{' '}
                <strong className="font-mono-num text-[var(--accent-text)]">{protocolElo} Elo</strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setCardModalOpen(true)}
            className="min-h-[44px] px-4 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium flex items-center gap-1.5 spring-transition transition-colors cursor-pointer"
          >
            <ImageIcon className="w-4 h-4" />
            <span>Generate Rank Card</span>
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1 matte-inset rounded-[16px] p-1 text-xs">
          {[
            { id: 'strategy', label: 'Strategy Radar' },
            { id: 'blunder', label: 'Blunder DNA' },
            { id: 'drill', label: 'Nemesis Drill' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setRadarTab(tab.id)}
              className={`min-h-[44px] px-2 rounded-[12px] font-medium spring-transition transition-all cursor-pointer ${
                radarTab === tab.id
                  ? 'bg-[var(--accent)] text-white shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab 1: 6-Axis Strategy Radar */}
      {radarTab === 'strategy' && (
        <div className="matte-card rounded-[24px] p-5 space-y-4">
          <StrategyRadarSvg axes={strategyAxes} />
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {strategyAxes.map((ax) => (
              <div
                key={ax.axis}
                className="matte-inset rounded-[14px] p-3 flex items-center justify-between text-xs"
              >
                <span className="font-medium text-[var(--text-primary)]">{ax.axis}</span>
                <span className="font-mono-num font-semibold text-[var(--success-text)]">
                  {ax.score}%
                </span>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setRadarTab('drill')}
            className="w-full min-h-[44px] rounded-full matte-inset hover:border-[var(--accent)] text-xs font-medium text-[var(--text-primary)] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Crosshair className="w-4 h-4 text-[var(--danger-text)]" />
            <span>Train Nemesis Weakness: {nemesisCategory}</span>
          </button>
        </div>
      )}

      {/* Tab 2: Blunder DNA */}
      {radarTab === 'blunder' && (
        <div className="matte-card rounded-[24px] p-5 space-y-4">
          <RadarChart dna={state.dna} />
          <div className="space-y-2">
            {DNA_CATEGORIES.map((cat) => {
              const info = state.dna[cat] || { mistakes: 0, drilled: 0, mastery: 50 };
              const isNemesis = cat === nemesisCategory;
              const active = cat === drillCategory;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleSelectCategory(cat, true)}
                  className={`w-full min-h-[44px] p-3 rounded-[14px] border text-left spring-transition transition-all cursor-pointer ${
                    active
                      ? 'bg-[var(--accent-tint)] border-[var(--accent-border)]'
                      : 'matte-inset hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                      {isNemesis && <Flame className="w-3.5 h-3.5 text-[var(--danger-text)]" />}
                      <span>{cat}</span>
                    </div>
                    <div className="flex items-center gap-2.5 font-mono-num text-xs">
                      <span className="text-[var(--danger-text)]">{info.mistakes} slips</span>
                      <span className="text-[var(--accent-text)] font-semibold">{info.mastery}%</span>
                    </div>
                  </div>
                  <div className="mt-2 h-1.5 rounded-full bg-[var(--surface)] overflow-hidden">
                    <div
                      className="h-full spring-transition transition-all duration-300"
                      style={{
                        width: `${info.mastery}%`,
                        backgroundColor: info.mastery < 45 ? '#FF453A' : '#0A84FF',
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab 3: Board-First Nemesis Drill */}
      {radarTab === 'drill' && (
        <>
          <div className="matte-card rounded-[20px] px-4 py-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-mono-num">
                <span className="text-[var(--danger-text)] font-semibold">NEMESIS DRILL</span>
                <span className="text-[var(--text-muted)]">·</span>
                <span className="text-[var(--accent-text)]">
                  {drillCategory} ({(drillIndex % drillDeck.length) + 1}/{drillDeck.length})
                </span>
              </div>
              <p className="text-sm text-[var(--text-primary)] mt-0.5 leading-snug">
                {currentDrill.hook}
              </p>
            </div>
          </div>

          <div className="w-full max-w-[560px] mx-auto">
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

          <div className="flex justify-center">
            <FloatingControlPill items={drillDockItems} />
          </div>

          {drillMsg && (
            <div
              className={`matte-card rounded-[20px] p-4 flex flex-wrap items-center justify-between gap-3 ${
                drillMsg.tone === 'danger'
                  ? 'border-[var(--danger-border)] bg-[var(--danger-tint)]'
                  : 'border-[var(--success-border)] bg-[var(--success-tint)]'
              }`}
            >
              <div className="flex items-start gap-2.5 text-sm text-[var(--text-primary)]">
                {drillMsg.tone === 'danger' ? (
                  <ShieldAlert className="w-4 h-4 text-[var(--danger-text)] shrink-0 mt-0.5" />
                ) : (
                  <Sparkles className="w-4 h-4 text-[var(--success-text)] shrink-0 mt-0.5" />
                )}
                <span>{drillMsg.text}</span>
              </div>

              {drillStatus === 'cleared' && (
                <button
                  type="button"
                  onClick={handleNextDrill}
                  className="min-h-[44px] px-4 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-medium text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Next Drill</span>
                </button>
              )}
            </div>
          )}

          <InspectorSheet
            isOpen={inspectorOpen}
            onClose={() => setInspectorOpen(false)}
            title="Nemesis Drill Focus"
            subtitle="Spaced-repetition drills generated from your lowest-mastery category."
            badge={nemesisCategory}
          >
            <div className="space-y-2">
              {DNA_CATEGORIES.map((cat) => {
                const info = state.dna[cat] || { mistakes: 0, drilled: 0, mastery: 50 };
                const active = cat === drillCategory;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => handleSelectCategory(cat, true)}
                    className={`w-full min-h-[44px] p-3 rounded-[14px] border text-left flex items-center justify-between text-xs cursor-pointer ${
                      active
                        ? 'bg-[var(--accent-tint)] border-[var(--accent-border)]'
                        : 'matte-card hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <span className="font-medium text-[var(--text-primary)]">{cat}</span>
                    <span className="font-mono-num text-[var(--accent-text)] font-semibold">
                      {info.mastery}% ({info.mistakes} slips)
                    </span>
                  </button>
                );
              })}
            </div>
          </InspectorSheet>
        </>
      )}

      {/* Liquid Glass Shareable PNG Rank Card Modal */}
      {cardModalOpen && (
        <div
          className="fixed inset-0 z-[95] bg-[var(--scrim)] backdrop-blur-[3px] flex items-center justify-center p-4"
          onClick={() => setCardModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="liquid-glass w-full max-w-3xl rounded-[28px] p-5 space-y-4 animate-modal-pop"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-semibold text-lg text-[var(--text-primary)]">
                  Shareable Protocol Rank Card
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Rendered live from your Elo tier, streak, and 6-axis strategy radar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCardModalOpen(false)}
                aria-label="Close Rank Card modal"
                className="min-w-[44px] min-h-[44px] rounded-full matte-inset text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-[16px] overflow-hidden border border-[var(--border-hairline)] bg-[#0A0A0C]">
              <canvas ref={canvasRef} className="w-full h-auto block" />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleDownloadRankCard}
                className="min-h-[44px] px-5 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-display font-semibold text-sm flex items-center gap-2 cursor-pointer"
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
