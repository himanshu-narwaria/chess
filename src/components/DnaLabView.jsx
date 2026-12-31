import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { Download, Image as ImageIcon, RotateCcw, Target, Trophy, X } from 'lucide-react';
import { DNA_CATEGORIES, MISSIONS } from '../data/campaignData';
import { getRankForXp } from '../data/sparringData';
import { getNemesisCategory, getQuestCards } from '../utils/storage';
import {
  computeStrategyAxes,
  estimateProtocolElo,
  renderRankCardToCanvas,
} from '../utils/rankCardGenerator';
import { ChessBoard } from './ChessBoard';
import { MenuRow, Message, PlayShell, ResultPanel } from './PlayShell';
import { SetupScreen } from './SetupScreen';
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
    <svg viewBox="0 0 280 280" className="w-full max-w-[340px] mx-auto overflow-visible" role="img" aria-label={axes.map((a) => `${a.axis} ${a.score}`).join(', ')}>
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
        fill="var(--accent-tint)"
        stroke="var(--accent-text)"
        strokeWidth="2"
      />

      {points.map((p) => (
        <g key={p.axis}>
          <circle cx={p.x} cy={p.y} r="3.8" fill="var(--accent-text)" stroke="var(--canvas)" strokeWidth="1.5" />
          <text
            x={p.lx}
            y={p.ly}
            textAnchor="middle"
            dominantBaseline="middle"
            fill="var(--text-secondary)"
            fontSize="11"
            fontWeight="600"
          >
            {p.axis} {p.score}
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
  drilling,
  onAwardXp,
  onIncrementQuest,
  onOpenDrill,
  onOpenQuests,
  onBack,
}) {
  const nemesisCategory = useMemo(() => getNemesisCategory(state.dna), [state.dna]);
  const strategyAxes = useMemo(() => computeStrategyAxes(state), [state]);
  const protocolElo = useMemo(() => estimateProtocolElo(state), [state]);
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

  const openDrill = (cat) => {
    setDrillCategory(cat);
    setDrillIndex(0);
    const first = MISSIONS.find((m) => m.dnaCategory === cat) || MISSIONS[0];
    loadDrill(first);
    onOpenDrill();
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
        setDrillMsg({
          tone: 'good',
          text: currentDrill.takeaway,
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
    setDrillMsg({
      tone: 'danger',
      text: `${moveObj.san} isn’t it. Try again.`,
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

  if (drilling) {
    const position = `${(drillIndex % drillDeck.length) + 1} of ${drillDeck.length}`;
    return (
      <PlayShell
        title={drillCategory}
        detail={position}
        onBack={onBack}
        top={<p className="play-prompt">{currentDrill.hook}</p>}
        board={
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
            onMoveAttempt={handleMoveAttempt}
          />
        }
        message={
          drillMsg ? (
            <Message tone={drillMsg.tone}>{drillMsg.text}</Message>
          ) : (
            <Message>{currentDrill.playerColor === 'w' ? 'White to move' : 'Black to move'}</Message>
          )
        }
        panel={
          drillStatus === 'cleared' && (
            <ResultPanel
              title="Solved"
              detail={drillMsg?.text}
              actions={[
                { label: 'Next puzzle', onClick: handleNextDrill },
                { label: 'Done', onClick: onBack },
              ]}
            />
          )
        }
        menu={(close) => (
          <MenuRow
            icon={RotateCcw}
            label="Restart puzzle"
            onClick={() => {
              close();
              loadDrill(currentDrill);
            }}
          />
        )}
      />
    );
  }

  const { current: rank, next } = getRankForXp(state.xp);
  const quests = getQuestCards(state.quests);
  const claimable = quests.filter((q) => q.completed && !q.claimed).length;
  const { wins, losses, draws } = state.sparringStats;

  return (
    <>
      <SetupScreen
        title="Progress"
        heading={rank.name}
        detail={next ? `${state.xp} XP. ${next.minXp - state.xp} more to reach ${next.name}.` : `${state.xp} XP. Top rank.`}
      >
        <div className="space-y-6">
          <div className="menu-group">
            <MenuRow
              icon={Target}
              label="Train your weakest skill"
              detail={nemesisCategory}
              onClick={() => openDrill(nemesisCategory)}
            />
            <MenuRow
              icon={Trophy}
              label="Daily goals"
              detail={
                claimable
                  ? `${claimable} reward${claimable > 1 ? 's' : ''} to claim`
                  : `${quests.filter((q) => q.completed).length} of ${quests.length} done`
              }
              onClick={onOpenQuests}
            />
            <MenuRow icon={ImageIcon} label="Share your rank card" onClick={() => setCardModalOpen(true)} />
          </div>

          <section aria-labelledby="skills">
            <h3 id="skills" className="section-title">
              Skills
            </h3>
            <StrategyRadarSvg axes={strategyAxes} />
          </section>

          <section aria-labelledby="weak-spots">
            <h3 id="weak-spots" className="section-title">
              Practice by theme
            </h3>
            <div className="menu-group">
              {DNA_CATEGORIES.map((cat) => {
                const { mastery, mistakes } = state.dna[cat];
                return (
                  <button key={cat} type="button" onClick={() => openDrill(cat)} className="menu-row">
                    <span className="flex-1 min-w-0">
                      <span className="flex justify-between gap-3 text-[15px] text-[var(--text-primary)]">
                        {cat}
                        <span className="font-mono-num text-[13px] text-[var(--text-secondary)]">
                          {mistakes > 0 && `${mistakes} slip${mistakes === 1 ? '' : 's'}, `}
                          {mastery}%
                        </span>
                      </span>
                      <span className="block mt-2 h-1 rounded-full bg-[var(--surface-elevated)] overflow-hidden">
                        <span className="block h-full rounded-full bg-[var(--accent)]" style={{ width: `${mastery}%` }} />
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <p className="text-sm text-[var(--text-secondary)] pb-8">
            Against rivals: {wins} won, {draws} drawn, {losses} lost. Estimated rating from your training: {protocolElo}.
          </p>
        </div>
      </SetupScreen>

      {cardModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Your rank card"
          className="fixed inset-0 z-[95] bg-[var(--scrim)] flex items-center justify-center p-4"
          onClick={() => setCardModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="liquid-glass w-full max-w-3xl rounded-[28px] p-5 space-y-4 animate-modal-pop"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display font-semibold text-lg text-[var(--text-primary)]">Your rank card</h2>
              <button type="button" autoFocus onClick={() => setCardModalOpen(false)} aria-label="Close rank card" className="icon-button">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-[16px] overflow-hidden border border-[var(--border-hairline)] bg-[#0A0A0C]">
              <canvas ref={canvasRef} className="w-full h-auto block" />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleDownloadRankCard}
                className="primary-button inline-flex items-center gap-2"
              >
                <Download className="w-4 h-4" />
                <span>Download image</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
