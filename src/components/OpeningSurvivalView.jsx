import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  CheckCircle2,
  Compass,
  Eye,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Target,
} from 'lucide-react';
import { OPENING_SYSTEMS } from '../data/phase3Data';
import { ChessBoard } from './ChessBoard';
import { computeXRayAnalysis, translateMoveFeedback } from '../engine/chessAnalytics';
import { stockfishBridge } from '../engine/stockfishBridge';
import { soundEngine } from '../utils/soundEngine';
import { broadcastEngine } from '../utils/broadcastEngine';

export function OpeningSurvivalView({
  state,
  setState,
  boardTheme,
  xrayEnabled,
  onToggleXray,
  onAwardXp,
  onLogBlunder,
}) {
  const [selectedId, setSelectedId] = useState(OPENING_SYSTEMS[0].id);
  const system = useMemo(
    () => OPENING_SYSTEMS.find((s) => s.id === selectedId) || OPENING_SYSTEMS[0],
    [selectedId]
  );

  const [fen, setFen] = useState(system.startFen);
  const [lastMove, setLastMove] = useState(null);
  const [evalCp, setEvalCp] = useState(0);
  const [thinking, setThinking] = useState(false);
  const [status, setStatus] = useState('playing'); // 'playing' | 'rewinding' | 'survived'
  const [feedback, setFeedback] = useState({
    tone: 'neutral',
    text: system.planSummary,
  });
  const [callout, setCallout] = useState(null);
  const [shakeType, setShakeType] = useState(null);
  const [executedBreaks, setExecutedBreaks] = useState([]);
  const [showOverlayGuides, setShowOverlayGuides] = useState(true);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    stockfishBridge.init();
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const resetSystem = (sys = system) => {
    setFen(sys.startFen);
    setLastMove(null);
    setEvalCp(0);
    setThinking(false);
    setStatus('playing');
    setExecutedBreaks([]);
    setFeedback({ tone: 'neutral', text: sys.planSummary });
    setCallout(null);
  };

  useEffect(() => {
    resetSystem(system);
  }, [system.id]);

  const chessObj = useMemo(() => new Chess(fen), [fen]);
  const moveNumber = chessObj.moveNumber();
  const targetMoveNumber = 10;
  const xray = useMemo(() => (xrayEnabled ? computeXRayAnalysis(fen) : null), [fen, xrayEnabled]);

  const { arrows, pulses } = useMemo(() => {
    if (!showOverlayGuides || status !== 'playing') return { arrows: [], pulses: [] };
    return {
      arrows: [{ from: system.pawnBreak.from, to: system.pawnBreak.to, color: 'cyan' }],
      pulses: system.targetZone.map((sq) => ({ square: sq, color: 'amber' })),
    };
  }, [system, showOverlayGuides, status]);

  const handleMoveAttempt = async ({ from, to, promotion }) => {
    if (status !== 'playing' || thinking) return;

    const chess = new Chess(fen);
    if (chess.turn() !== system.playerColor) return;

    let moveObj;
    try {
      moveObj = chess.move({ from, to, promotion });
    } catch {
      return;
    }
    if (!moveObj) return;

    const cleanSan = moveObj.san.replace(/[+#]/g, '');
    const trap = system.amateurTraps.find(
      (t) => t.san.replace(/[+#]/g, '') === cleanSan
    );

    // 1. Punish known amateur opening traps immediately in 1 punchy sentence!
    if (trap) {
      const prevFen = fen;
      setFen(chess.fen());
      setLastMove({ from: moveObj.from, to: moveObj.to });
      setStatus('rewinding');
      soundEngine.playDefeat();
      setShakeType('heavy');
      setTimeout(() => mountedRef.current && setShakeType(null), 380);
      setCallout({ id: Date.now(), text: 'AMATEUR TRAP!', tone: 'danger' });
      broadcastEngine.announceBlunder(trap.reason);
      onLogBlunder('Structure & Prophylaxis');
      setFeedback({ tone: 'danger', text: trap.reason });

      setTimeout(() => {
        if (!mountedRef.current) return;
        soundEngine.playRewind();
        setFen(prevFen);
        setLastMove(null);
        setStatus('playing');
      }, 1500);
      return;
    }

    const nextFen = chess.fen();
    const prevFen = fen;
    setFen(nextFen);
    setLastMove({ from: moveObj.from, to: moveObj.to });
    setThinking(true);

    // 2. Evaluate move against Stockfish / JS fallback to catch tactical blunders
    const evalRes = await stockfishBridge.analyze(nextFen, {
      depth: 7,
      movetime: 220,
      skillLevel: 14,
      multiPv: 2,
    });
    if (!mountedRef.current) return;

    const mult = system.playerColor === 'w' ? 1 : -1;
    const pBefore = evalCp * mult;
    const pAfter = (evalRes.evalCp ?? evalCp) * mult;
    const drop = pBefore - pAfter;

    if (drop >= 135) {
      setThinking(false);
      setStatus('rewinding');
      soundEngine.playDefeat();
      setShakeType('heavy');
      setTimeout(() => mountedRef.current && setShakeType(null), 380);
      setCallout({ id: Date.now(), text: 'TACTICAL SLIP!', tone: 'danger' });

      const human = translateMoveFeedback({
        fenBefore: prevFen,
        fenAfter: nextFen,
        move: moveObj,
        playerColor: system.playerColor,
        evalBeforeCp: evalCp,
        evalAfterCp: evalRes.evalCp ?? evalCp,
      });
      broadcastEngine.announceBlunder(human.headline);
      onLogBlunder(human.category || 'Hanging Pieces');
      setFeedback({ tone: 'danger', text: human.headline });

      setTimeout(() => {
        if (!mountedRef.current) return;
        soundEngine.playRewind();
        setFen(prevFen);
        setLastMove(null);
        setStatus('playing');
      }, 1450);
      return;
    }

    // Move accepted! Play audio + praise strategic idea
    setEvalCp(evalRes.evalCp ?? evalCp);
    if (chess.isCheck()) {
      soundEngine.playCheck();
      broadcastEngine.announceCheck();
    } else if (moveObj.captured) {
      soundEngine.playCapture();
    } else {
      soundEngine.playMove();
    }

    const isKeyBreak = system.keyBreakSans.includes(cleanSan);
    if (isKeyBreak && !executedBreaks.includes(cleanSan)) {
      setExecutedBreaks((prev) => [...prev, cleanSan]);
      soundEngine.playCombo(executedBreaks.length + 1);
      setCallout({ id: Date.now(), text: `${cleanSan}! KEY PLAN`, tone: 'cyan' });
      const msg =
        system.breakMessages[cleanSan] ||
        `Strong ${system.name} plan—sticking to your target squares!`;
      setFeedback({ tone: 'good', text: msg });
      broadcastEngine.announceBreakthrough(msg);
      onAwardXp(20);
    } else if (system.goodPlans.includes(cleanSan)) {
      setFeedback({
        tone: 'good',
        text:
          system.breakMessages[cleanSan] ||
          `${moveObj.san} develops smoothly toward your ${system.targetSquare} target plan!`,
      });
      onAwardXp(10);
    } else {
      setFeedback({
        tone: 'good',
        text: `${moveObj.san} holds steady—keep aiming toward ${system.pawnBreak.label}.`,
      });
    }

    setState((prev) => ({
      ...prev,
      openingStats: {
        ...prev.openingStats,
        survivalMoves: (prev.openingStats?.survivalMoves || 0) + 1,
      },
    }));

    // Check if player survived through Move 10!
    if (chess.moveNumber() > targetMoveNumber || (system.playerColor === 'b' && chess.moveNumber() >= targetMoveNumber)) {
      setThinking(false);
      setStatus('survived');
      soundEngine.playVictory();
      setCallout({ id: Date.now(), text: 'OPENING SURVIVED!', tone: 'cyan' });
      broadcastEngine.announceBreakthrough(`${system.name} mastered! Solid setup through move ten!`);
      onAwardXp(100);
      setState((prev) => {
        const mastered = prev.openingStats?.masteredSystems || [];
        return {
          ...prev,
          openingStats: {
            ...prev.openingStats,
            masteredSystems: mastered.includes(system.id) ? mastered : [...mastered, system.id],
          },
        };
      });
      return;
    }

    // Play realistic opponent reply
    if (evalRes.bestMove && !chess.isGameOver()) {
      const repUci = evalRes.bestMove;
      const repObj = chess.move({
        from: repUci.slice(0, 2),
        to: repUci.slice(2, 4),
        promotion: repUci.length > 4 ? repUci[4] : undefined,
      });
      if (repObj) {
        setTimeout(() => {
          if (!mountedRef.current) return;
          setFen(chess.fen());
          setLastMove({ from: repObj.from, to: repObj.to });
          setEvalCp(evalRes.evalCp ?? evalCp);
          if (repObj.captured) soundEngine.playCapture();
          else soundEngine.playMove();
          setThinking(false);

          if (chess.moveNumber() > targetMoveNumber) {
            setStatus('survived');
            soundEngine.playVictory();
            setCallout({ id: Date.now(), text: 'OPENING SURVIVED!', tone: 'cyan' });
            onAwardXp(100);
            setState((prev) => {
              const mastered = prev.openingStats?.masteredSystems || [];
              return {
                ...prev,
                openingStats: {
                  ...prev.openingStats,
                  masteredSystems: mastered.includes(system.id) ? mastered : [...mastered, system.id],
                },
              };
            });
          }
        }, 360);
        return;
      }
    }

    setThinking(false);
  };

  const masteredList = state.openingStats?.masteredSystems || [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Playable Opening Board */}
      <div className="lg:col-span-7 flex flex-col gap-3">
        <div className="glass-panel rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-emerald-500/18 border border-emerald-400/40 text-[11px] font-mono-num font-bold text-emerald-300 flex items-center gap-1">
                <Compass className="w-3.5 h-3.5" /> OPENING SURVIVAL LAB
              </span>
              <span className="text-xs font-mono-num text-cyan-300 font-bold">
                Move {Math.min(moveNumber, targetMoveNumber)}/{targetMoveNumber}
              </span>
            </div>
            <h2 className="text-lg font-display font-bold text-white mt-0.5">
              {system.name} · <span className="text-slate-400 text-sm font-normal">{system.sideLabel}</span>
            </h2>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowOverlayGuides((v) => !v)}
              className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                showOverlayGuides
                  ? 'bg-amber-500/18 border-amber-400/50 text-amber-200'
                  : 'bg-slate-900/80 border-slate-700 text-slate-300'
              }`}
            >
              <Target className="w-3.5 h-3.5" />
              <span>Guides {showOverlayGuides ? 'ON' : 'OFF'}</span>
            </button>
            <button
              type="button"
              onClick={onToggleXray}
              className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                xrayEnabled
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                  : 'bg-slate-900/80 border-slate-700 text-slate-300'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>X-Ray</span>
            </button>
            <button
              type="button"
              onClick={() => resetSystem(system)}
              className="px-2.5 py-1.5 rounded-xl bg-slate-900/80 border border-slate-700 text-xs font-semibold text-slate-300 flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        <div className="w-full max-w-[530px] mx-auto">
          <ChessBoard
            fen={fen}
            orientation={system.playerColor}
            themeId={boardTheme}
            interactive={status === 'playing' && !thinking}
            allowedColor={system.playerColor}
            lastMove={lastMove}
            arrows={arrows}
            pulses={pulses}
            xray={xray}
            xrayEnabled={xrayEnabled}
            shakeType={shakeType}
            callout={callout}
            onMoveAttempt={handleMoveAttempt}
          />
        </div>
      </div>

      {/* Right: 4 Core Systems + Strategic Targets */}
      <div className="lg:col-span-5 space-y-4">
        <div className="glass-panel rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-sm text-white">
              4 Core Systems (Zero Rote Memorization)
            </h3>
            <span className="text-[11px] font-mono-num text-emerald-300">
              {masteredList.length}/4 Mastered
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {OPENING_SYSTEMS.map((sys) => {
              const active = sys.id === system.id;
              const isMastered = masteredList.includes(sys.id);
              return (
                <button
                  key={sys.id}
                  type="button"
                  onClick={() => setSelectedId(sys.id)}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    active
                      ? 'bg-cyan-500/18 border-cyan-400 text-white'
                      : 'bg-slate-900/75 border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-display font-bold text-xs">{sys.name}</span>
                    {isMastered && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                  </div>
                  <div className="text-[10px] font-mono-num text-slate-400 mt-0.5">
                    {sys.sideLabel} · Target {sys.targetSquare}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Target Square & Pawn Break HUD */}
        <div className="glass-panel rounded-2xl p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl bg-amber-500/10 border border-amber-400/35 p-2.5">
              <div className="text-[10px] font-mono-num uppercase text-amber-300 font-bold">
                Target Square
              </div>
              <div className="font-display font-bold text-white text-sm mt-0.5">
                {system.targetZone.join(' & ').toUpperCase()}
              </div>
            </div>
            <div className="rounded-xl bg-cyan-500/10 border border-cyan-400/35 p-2.5">
              <div className="text-[10px] font-mono-num uppercase text-cyan-300 font-bold">
                Key Pawn Break
              </div>
              <div className="font-display font-bold text-white text-sm mt-0.5">
                {system.pawnBreak.label}
              </div>
            </div>
          </div>

          <div
            className={`rounded-xl p-3.5 border text-sm font-medium flex items-start gap-2.5 ${
              feedback.tone === 'danger'
                ? 'bg-rose-950/60 border-rose-500/50 text-rose-100'
                : feedback.tone === 'good'
                  ? 'bg-emerald-950/55 border-emerald-500/45 text-emerald-100'
                  : 'bg-slate-900/85 border-slate-700/70 text-slate-100'
            }`}
          >
            {feedback.tone === 'danger' ? (
              <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            ) : (
              <Sparkles className="w-5 h-5 text-cyan-300 shrink-0 mt-0.5" />
            )}
            <span>{feedback.text}</span>
          </div>

          {/* Key Ideas Tracked */}
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-slate-400 font-mono-num mr-1">Key Plans:</span>
            {system.keyBreakSans.map((san) => {
              const hit = executedBreaks.includes(san);
              return (
                <span
                  key={san}
                  className={`px-2 py-0.5 rounded-md font-mono-num font-bold border ${
                    hit
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                      : 'bg-slate-900 border-slate-700 text-slate-400'
                  }`}
                >
                  {hit ? `✓ ${san}` : san}
                </span>
              );
            })}
          </div>

          {status === 'survived' && (
            <div className="rounded-xl bg-gradient-to-r from-emerald-950/80 to-cyan-950/80 border border-emerald-400/50 p-3.5 flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-emerald-100">
                Survived to Move 10 without falling for amateur traps! +100 XP
              </div>
              <button
                type="button"
                onClick={() => resetSystem(system)}
                className="px-3 py-1.5 rounded-lg bg-cyan-400 text-slate-950 font-bold text-xs cursor-pointer shrink-0"
              >
                Drill Again
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
