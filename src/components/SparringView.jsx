import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  Bot,
  Cpu,
  Eye,
  Lightbulb,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Undo2,
} from 'lucide-react';
import { SPARRING_BOTS } from '../data/sparringData';
import { ChessBoard } from './ChessBoard';
import { computeXRayAnalysis, formatHumanEval, translateMoveFeedback } from '../engine/chessAnalytics';
import { stockfishBridge } from '../engine/stockfishBridge';
import { soundEngine } from '../utils/soundEngine';
import { broadcastEngine } from '../utils/broadcastEngine';

export function SparringView({
  xrayEnabled,
  onToggleXray,
  boardTheme,
  onAwardXp,
  onLogBlunder,
  onIncrementQuest,
  setState,
}) {
  const [selectedBotId, setSelectedBotId] = useState('blaze');
  const [playerColor, setPlayerColor] = useState('w');
  const [fen, setFen] = useState('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  const [historySnapshots, setHistorySnapshots] = useState([]); // [{ fen, evalCp, lastMove }]
  const [lastMove, setLastMove] = useState(null);
  const [thinking, setThinking] = useState(false);
  const [engineMode, setEngineMode] = useState(stockfishBridge.mode);
  const [evalState, setEvalState] = useState({ cp: 0, mateIn: null });
  const [coachFeed, setCoachFeed] = useState({
    tone: 'neutral',
    text: 'Follow your Opening Compass: seize the center, develop Knights/Bishops, and castle early.',
  });
  const [botLine, setBotLine] = useState(SPARRING_BOTS[0].taunts.opening);
  const [hintLevel, setHintLevel] = useState(0);
  const [hintData, setHintData] = useState(null); // { nudgeSq, question, arrow, reason }
  const [callout, setCallout] = useState(null);
  const [shakeType, setShakeType] = useState(null);
  const [gameOverText, setGameOverText] = useState(null);
  const [swingBurst, setSwingBurst] = useState(null); // { id, side: 'player'|'rival' }
  const [botReactionTone, setBotReactionTone] = useState('normal'); // 'normal'|'shocked'|'taunt'

  const bot = useMemo(
    () => SPARRING_BOTS.find((b) => b.id === selectedBotId) || SPARRING_BOTS[0],
    [selectedBotId]
  );

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    const unsub = stockfishBridge.onStatusChange(({ mode }) => {
      if (mountedRef.current) setEngineMode(mode);
    });
    stockfishBridge.init();
    return () => {
      mountedRef.current = false;
      unsub();
    };
  }, []);

  const xray = useMemo(() => (xrayEnabled ? computeXRayAnalysis(fen) : null), [fen, xrayEnabled]);

  const triggerCallout = (text, tone = 'cyan') => {
    setCallout({ id: Date.now() + Math.random(), text, tone });
  };

  const triggerShake = (type) => {
    setShakeType(type);
    setTimeout(() => mountedRef.current && setShakeType(null), 380);
  };

  const startNewGame = (botId = selectedBotId, color = playerColor) => {
    const chosenBot = SPARRING_BOTS.find((b) => b.id === botId) || SPARRING_BOTS[0];
    const initialFen = chosenBot.recommendedStartFen;
    setSelectedBotId(botId);
    setPlayerColor(color);
    setFen(initialFen);
    setHistorySnapshots([]);
    setLastMove(null);
    setEvalState({ cp: 0, mateIn: null });
    setHintLevel(0);
    setHintData(null);
    setGameOverText(null);
    setSwingBurst(null);
    setBotReactionTone('normal');
    setBotLine(chosenBot.taunts.opening);
    setCoachFeed({
      tone: 'neutral',
      text: `Scout report on ${chosenBot.name}: ${chosenBot.blindSpot}`,
    });

    if (color === 'b') {
      runBotMove(initialFen, chosenBot, 0);
    }
  };

  const checkGameEnd = (chessObj) => {
    if (!chessObj.isGameOver()) return false;
    if (chessObj.isCheckmate()) {
      const winner = chessObj.turn() === 'w' ? 'b' : 'w';
      const playerWon = winner === playerColor;
      setGameOverText(
        playerWon
          ? `CHECKMATE! You dismantled ${bot.name}!`
          : `Checkmate — ${bot.name} caught your King. Rewind or rematch!`
      );
      if (playerWon) {
        soundEngine.playVictory();
        triggerCallout('VICTORY!', 'cyan');
        onAwardXp(150);
        setState((prev) => ({
          ...prev,
          sparringStats: {
            ...prev.sparringStats,
            gamesPlayed: prev.sparringStats.gamesPlayed + 1,
            wins: prev.sparringStats.wins + 1,
          },
        }));
      } else {
        soundEngine.playDefeat();
      }
      return true;
    }
    setGameOverText('Game Drawn — stalemate or insufficient material.');
    return true;
  };

  const updateEvalWithSwingCheck = (nextCp, nextMate, prevCp) => {
    setEvalState({ cp: nextCp, mateIn: nextMate ?? null });
    const mult = playerColor === 'w' ? 1 : -1;
    const prevPlayerCp = (prevCp ?? 0) * mult;
    const nextPlayerCp = (nextCp ?? 0) * mult;
    const delta = nextPlayerCp - prevPlayerCp;

    if (Math.abs(delta) >= 240 || (Math.abs(nextPlayerCp) >= 300 && Math.abs(prevPlayerCp) < 300)) {
      soundEngine.playCrack();
      setSwingBurst({
        id: Date.now(),
        side: nextPlayerCp >= 0 ? 'player' : 'rival',
      });
      setTimeout(() => mountedRef.current && setSwingBurst(null), 950);
    }
  };

  const runBotMove = async (currentFen, activeBot, prevEvalCp) => {
    setThinking(true);
    const botWasInCheck = new Chess(currentFen).isCheck();
    try {
      const res = await stockfishBridge.analyze(currentFen, {
        depth: activeBot.depth,
        movetime: activeBot.movetime,
        skillLevel: activeBot.skillLevel,
        multiPv: 3,
        personality: activeBot.personality,
      });

      if (!mountedRef.current) return;
      const chess = new Chess(currentFen);
      if (chess.isGameOver() || !res.bestMove) {
        setThinking(false);
        return;
      }

      // Add subtle human-like imperfection for lower-Elo personalities
      let chosenUci = res.bestMove;
      if (activeBot.elo <= 1100 && res.candidates.length >= 2 && Math.random() < 0.28) {
        const alt = res.candidates[1];
        if (alt && Math.abs((alt.score ?? 0) - (res.evalCp ?? 0)) < 110) {
          chosenUci = alt.uci;
        }
      }

      const moveObj = chess.move({
        from: chosenUci.slice(0, 2),
        to: chosenUci.slice(2, 4),
        promotion: chosenUci.length > 4 ? chosenUci[4] : undefined,
      });

      if (moveObj) {
        const nextFen = chess.fen();
        setFen(nextFen);
        setLastMove({ from: moveObj.from, to: moveObj.to });
        updateEvalWithSwingCheck(res.evalCp ?? prevEvalCp, res.mateIn ?? null, prevEvalCp);

        const afterBotXray = computeXRayAnalysis(nextFen);
        const oppHanging = afterBotXray.undefended.find(
          (u) => u.color !== playerColor && u.severity === 'critical'
        );
        const playerHungHeavy = afterBotXray.undefended.find(
          (u) => u.color === playerColor && u.severity === 'critical' && (u.type === 'q' || u.type === 'r')
        );

        if (chess.isCheck()) {
          soundEngine.playCheck();
          triggerShake('light');
          setBotReactionTone('taunt');
          setBotLine(activeBot.taunts.check);
        } else if (playerHungHeavy && activeBot.events?.playerHungHeavy) {
          soundEngine.playCapture();
          setBotReactionTone('taunt');
          setBotLine(activeBot.events.playerHungHeavy);
        } else if (botWasInCheck && activeBot.events?.survivedCheck) {
          soundEngine.playMove();
          setBotReactionTone('taunt');
          setBotLine(activeBot.events.survivedCheck);
        } else if (moveObj.captured) {
          soundEngine.playCapture();
          setBotReactionTone('taunt');
          setBotLine(activeBot.taunts.capture);
        } else {
          soundEngine.playMove();
          setBotReactionTone('normal');
        }

        if (oppHanging) {
          setBotReactionTone('shocked');
          setBotLine(activeBot.taunts.blundered);
          setCoachFeed({
            tone: 'great',
            text: `${activeBot.name} just left a piece exposed on ${oppHanging.square} — punish it!`,
          });
        }

        checkGameEnd(chess);
      }
    } finally {
      if (mountedRef.current) setThinking(false);
    }
  };

  const handleMoveAttempt = async ({ from, to, promotion }) => {
    if (thinking || gameOverText) return;

    const chess = new Chess(fen);
    if (chess.turn() !== playerColor) return;

    const prevSnapshot = { fen, evalCp: evalState.cp, lastMove };
    let moveObj;
    try {
      moveObj = chess.move({ from, to, promotion });
    } catch {
      return;
    }
    if (!moveObj) return;

    const nextFen = chess.fen();
    setHistorySnapshots((prev) => [...prev, prevSnapshot]);
    setFen(nextFen);
    setLastMove({ from: moveObj.from, to: moveObj.to });
    setHintLevel(0);
    setHintData(null);

    if (chess.isCheckmate() || chess.isCheck()) {
      soundEngine.playCheck();
      triggerShake('light');
      broadcastEngine.announceCheck();
    } else if (moveObj.captured) {
      soundEngine.playCapture();
      triggerShake('light');
    } else {
      soundEngine.playMove();
    }

    onIncrementQuest('sparringMoves');
    setState((prev) => ({
      ...prev,
      sparringStats: {
        ...prev.sparringStats,
        totalMoves: prev.sparringStats.totalMoves + 1,
      },
    }));

    if (checkGameEnd(chess)) return;

    // Evaluate player's move & translate into human English
    const evalAfter = await stockfishBridge.analyze(nextFen, {
      depth: 8,
      movetime: 240,
      skillLevel: 20,
      multiPv: 1,
    });

    if (!mountedRef.current) return;
    const cpAfter = evalAfter.evalCp ?? evalState.cp;
    updateEvalWithSwingCheck(cpAfter, evalAfter.mateIn ?? null, prevSnapshot.evalCp);

    // Living Rival reactive trash-talk triggered by player's actual board events
    const afterPlayerXray = computeXRayAnalysis(nextFen);
    const botGotPinned = afterPlayerXray.pinLasers.some(
      (l) => l.attackerColor === playerColor && l.kind === 'absolute'
    );
    const playerHungHeavy = afterPlayerXray.undefended.find(
      (u) => u.color === playerColor && u.severity === 'critical' && (u.type === 'q' || u.type === 'r')
    );

    if (moveObj.captured === 'q' && bot.events?.lostQueen) {
      setBotReactionTone('shocked');
      setBotLine(bot.events.lostQueen);
    } else if (moveObj.captured === 'r' && bot.events?.lostRook) {
      setBotReactionTone('shocked');
      setBotLine(bot.events.lostRook);
    } else if (botGotPinned && bot.events?.pinned) {
      setBotReactionTone('shocked');
      setBotLine(bot.events.pinned);
    } else if (playerHungHeavy && bot.events?.playerHungHeavy) {
      setBotReactionTone('taunt');
      setBotLine(bot.events.playerHungHeavy);
    } else if (chess.isCheck() && bot.events?.playerChecked) {
      setBotReactionTone('shocked');
      setBotLine(bot.events.playerChecked);
    }

    const human = translateMoveFeedback({
      fenBefore: prevSnapshot.fen,
      fenAfter: nextFen,
      move: moveObj,
      playerColor,
      evalBeforeCp: prevSnapshot.evalCp,
      evalAfterCp: cpAfter,
    });

    setCoachFeed({ tone: human.tone, text: human.headline });

    if (human.tone === 'blunder') {
      triggerCallout('BLUNDER ALERT!', 'danger');
      broadcastEngine.announceBlunder(human.headline);
      if (human.category) onLogBlunder(human.category);
    } else if (human.tone === 'brilliant') {
      triggerCallout('SHARP MOVE!', 'cyan');
      broadcastEngine.announceBreakthrough(human.headline);
      onAwardXp(15);
    }

    await runBotMove(nextFen, bot, cpAfter);
  };

  const handleRewind = () => {
    if (thinking || historySnapshots.length === 0) return;
    soundEngine.playRewind();
    const last = historySnapshots[historySnapshots.length - 1];
    setHistorySnapshots((prev) => prev.slice(0, -1));
    setFen(last.fen);
    setLastMove(last.lastMove);
    setEvalState({ cp: last.evalCp, mateIn: null });
    setGameOverText(null);
    setHintLevel(0);
    setHintData(null);
    setCoachFeed({
      tone: 'neutral',
      text: 'Rewound! Scan for X-Ray danger and pick a sharper candidate move.',
    });
  };

  const handleSocraticHint = async () => {
    if (thinking || gameOverText) return;
    soundEngine.playHint();

    if (hintData && hintLevel < 3) {
      setHintLevel((l) => l + 1);
      return;
    }

    // Compute live Socratic hint using Stockfish / fallback MultiPV
    const analysis = await stockfishBridge.analyze(fen, {
      depth: 10,
      movetime: 320,
      skillLevel: 20,
      multiPv: 2,
    });
    if (!analysis.bestMove || analysis.bestMove.length < 4) return;

    const from = analysis.bestMove.slice(0, 2);
    const to = analysis.bestMove.slice(2, 4);
    const c = new Chess(fen);
    const piece = c.get(from);
    const targetPiece = c.get(to);
    const pieceNames = { p: 'pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' };
    const pName = pieceNames[piece?.type || 'p'];

    let question = `What does moving your ${pName} from ${from} achieve for piece activity or King safety?`;
    let reason = `Play ${analysis.candidates?.[0]?.san || `${from}-${to}`} to seize the initiative and improve your strongest piece.`;

    if (targetPiece) {
      question = `Is the enemy ${pieceNames[targetPiece.type]} on ${to} properly defended?`;
      reason = `Strike on ${to} (${analysis.candidates?.[0]?.san || `${from}x${to}`}) to cash in on tactical pressure!`;
    } else if (to === 'g1' || to === 'c1' || to === 'g8' || to === 'c8') {
      if (piece?.type === 'k') {
        question = 'Is your King still sitting in the center while lines are opening?';
        reason = 'Castle now to tuck your King away and activate your Rook!';
      }
    }

    setHintData({
      nudgeSq: [from, to],
      question,
      arrow: { from, to, color: 'emerald' },
      reason,
    });
    setHintLevel(1);
  };

  const hintPulses = useMemo(() => {
    if (hintLevel >= 1 && hintData?.nudgeSq) {
      return hintData.nudgeSq.map((sq) => ({ square: sq, color: 'cyan' }));
    }
    return [];
  }, [hintLevel, hintData]);

  const hintArrows = useMemo(() => {
    if (hintLevel >= 3 && hintData?.arrow) {
      return [hintData.arrow];
    }
    return [];
  }, [hintLevel, hintData]);

  // Visual momentum meter (0..100, 50 = even)
  const playerAdvantagePct = useMemo(() => {
    const mult = playerColor === 'w' ? 1 : -1;
    const pCp = (evalState.cp ?? 0) * mult;
    if (evalState.mateIn) {
      return evalState.mateIn * mult > 0 ? 96 : 4;
    }
    return Math.max(6, Math.min(94, 50 + Math.tanh(pCp / 420) * 44));
  }, [evalState, playerColor]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Board Column */}
      <div className="lg:col-span-7 flex flex-col gap-3">
        {/* Opponent & Human Eval Header */}
        <div className="glass-panel rounded-2xl px-4 py-3 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center shrink-0 mt-0.5">
                <Bot className="w-5 h-5 text-cyan-300" />
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-display font-bold text-white text-sm sm:text-base">
                    {bot.name} — {bot.title}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] font-mono-num text-cyan-300">
                    ~{bot.elo} Elo
                  </span>
                </div>
                {/* Living Rival Speech Bubble */}
                <div
                  className={`inline-block rounded-xl rounded-tl-sm px-2.5 py-1 text-xs border transition-colors ${
                    botReactionTone === 'shocked'
                      ? 'bg-rose-950/65 border-rose-400/45 text-rose-100'
                      : botReactionTone === 'taunt'
                        ? 'bg-amber-950/65 border-amber-400/45 text-amber-100'
                        : 'bg-slate-900/80 border-slate-700/70 text-slate-200'
                  }`}
                >
                  “{botLine}”
                </div>
              </div>
            </div>

            <div className="shrink-0 flex items-center gap-1.5 text-[11px] font-mono-num px-2 py-1 rounded-lg bg-slate-900/80 border border-slate-800 text-slate-300">
              <Cpu className="w-3.5 h-3.5 text-emerald-400" />
              <span>{engineMode === 'stockfish-19' ? 'SF-19 WASM' : 'JS Engine'}</span>
            </div>
          </div>

          {/* Cracking / Sparking Dramatic Momentum Eval Bar */}
          {(() => {
            const mult = playerColor === 'w' ? 1 : -1;
            const pCp = (evalState.cp ?? 0) * mult;
            const bigAdvantage = Math.abs(pCp) >= 300 || Boolean(evalState.mateIn);
            const playerCrushing = pCp >= 300 || (evalState.mateIn && evalState.mateIn * mult > 0);
            const rivalCrushing = pCp <= -300 || (evalState.mateIn && evalState.mateIn * mult < 0);

            return (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-semibold ${
                        playerCrushing
                          ? 'text-emerald-300'
                          : rivalCrushing
                            ? 'text-rose-300'
                            : 'text-cyan-300'
                      }`}
                    >
                      Momentum: {formatHumanEval(evalState.cp, evalState.mateIn, playerColor)}
                    </span>
                    {bigAdvantage && (
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-mono-num font-bold uppercase ${
                          playerCrushing
                            ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                            : 'bg-rose-500/20 text-rose-200 border border-rose-400/40'
                        }`}
                      >
                        {playerCrushing ? 'SURGE +3.0+' : 'FRACTURE -3.0+'}
                      </span>
                    )}
                  </div>
                  {thinking && (
                    <span className="font-mono-num text-amber-300 animate-pulse">
                      {bot.name} calculating...
                    </span>
                  )}
                </div>

                <div
                  className={`relative h-3 rounded-full overflow-visible bg-slate-800 border transition-colors ${
                    bigAdvantage
                      ? playerCrushing
                        ? 'border-emerald-400/70 shadow-[0_0_16px_rgba(16,185,129,0.45)]'
                        : 'border-rose-400/70 shadow-[0_0_16px_rgba(244,63,94,0.45)]'
                      : 'border-slate-700/70'
                  }`}
                >
                  <div className="w-full h-full rounded-full overflow-hidden flex">
                    <div
                      className={`h-full transition-all duration-300 ${
                        playerCrushing
                          ? 'bg-gradient-to-r from-cyan-300 via-emerald-400 to-teal-300'
                          : rivalCrushing
                            ? 'bg-gradient-to-r from-rose-500 to-amber-500'
                            : 'bg-gradient-to-r from-cyan-400 to-emerald-400'
                      }`}
                      style={{ width: `${playerAdvantagePct}%` }}
                    />
                  </div>

                  {/* SVG Lightning Crack Fracture on dramatic swings (+3.0+ or swing burst) */}
                  {(bigAdvantage || swingBurst) && (
                    <svg
                      viewBox="0 0 100 16"
                      preserveAspectRatio="none"
                      className="absolute inset-0 w-full h-full pointer-events-none"
                    >
                      <polyline
                        points="46,1 50,7 48,10 53,15"
                        fill="none"
                        stroke={rivalCrushing ? '#fecdd3' : '#ecfeff'}
                        strokeWidth="1.6"
                        className="animate-crack"
                      />
                      <polyline
                        points="50,7 55,4 57,9"
                        fill="none"
                        stroke="#fde68a"
                        strokeWidth="1.1"
                        className="animate-crack"
                      />
                    </svg>
                  )}

                  {/* Spark Burst Particles at Momentum Boundary */}
                  {swingBurst && (
                    <div
                      key={swingBurst.id}
                      className="absolute top-1/2 pointer-events-none"
                      style={{ left: `${playerAdvantagePct}%` }}
                    >
                      {[
                        { sx: '-14px', sy: '-14px', c: '#22d3ee' },
                        { sx: '14px', sy: '-12px', c: '#fbbf24' },
                        { sx: '-10px', sy: '14px', c: '#34d399' },
                        { sx: '16px', sy: '12px', c: '#f43f5e' },
                      ].map((sp, i) => (
                        <span
                          key={i}
                          className="absolute w-2 h-2 rounded-full animate-spark"
                          style={{
                            backgroundColor: sp.c,
                            '--sx': sp.sx,
                            '--sy': sp.sy,
                          }}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </div>

        <div className="w-full max-w-[530px] mx-auto">
          <ChessBoard
            fen={fen}
            orientation={playerColor}
            themeId={boardTheme}
            interactive={!thinking && !gameOverText}
            allowedColor={playerColor}
            lastMove={lastMove}
            arrows={hintArrows}
            pulses={hintPulses}
            xray={xray}
            xrayEnabled={xrayEnabled}
            shakeType={shakeType}
            callout={callout}
            onMoveAttempt={handleMoveAttempt}
          />
        </div>

        {/* Action Strip */}
        <div className="w-full max-w-[530px] mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleXray}
              className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                xrayEnabled
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                  : 'bg-slate-900/80 border-slate-700/70 text-slate-300'
              }`}
            >
              <Eye className="w-4 h-4" />
              <span>X-Ray {xrayEnabled ? 'ON' : 'OFF'}</span>
            </button>

            <button
              type="button"
              onClick={handleRewind}
              disabled={thinking || historySnapshots.length === 0}
              className="px-3 py-2 rounded-xl bg-slate-900/80 border border-slate-700/70 hover:border-amber-400/50 disabled:opacity-40 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5 text-amber-300" />
              <span>Rewind Move</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => startNewGame(selectedBotId, playerColor)}
            className="px-3 py-2 rounded-xl bg-slate-900/80 border border-slate-700/70 hover:border-cyan-400/50 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Rematch</span>
          </button>
        </div>
      </div>

      {/* Right Column: Personalities + Coach on Your Shoulder */}
      <div className="lg:col-span-5 flex flex-col gap-4">
        {/* Coach on Your Shoulder Card */}
        <div className="glass-panel rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-cyan-300" />
              <h3 className="font-display font-bold text-sm uppercase tracking-wider text-cyan-200">
                Coach On Your Shoulder
              </h3>
            </div>
            <span className="text-[11px] font-mono-num text-slate-400">Live Strategic Translation</span>
          </div>

          <div
            className={`rounded-xl p-3.5 border text-sm font-medium leading-snug ${
              coachFeed.tone === 'blunder'
                ? 'bg-rose-950/60 border-rose-500/50 text-rose-100'
                : coachFeed.tone === 'brilliant' || coachFeed.tone === 'great'
                  ? 'bg-emerald-950/55 border-emerald-500/45 text-emerald-100'
                  : coachFeed.tone === 'inaccuracy' || coachFeed.tone === 'warning'
                    ? 'bg-amber-950/55 border-amber-500/45 text-amber-100'
                    : 'bg-slate-900/85 border-slate-700/60 text-slate-100'
            }`}
          >
            {coachFeed.text}
          </div>

          {gameOverText && (
            <div className="rounded-xl bg-cyan-500/15 border border-cyan-400/50 p-3 flex items-center justify-between gap-3">
              <span className="text-sm font-semibold text-white">{gameOverText}</span>
              <button
                type="button"
                onClick={() => startNewGame(selectedBotId, playerColor)}
                className="px-3 py-1.5 rounded-lg bg-cyan-400 text-slate-950 font-bold text-xs cursor-pointer shrink-0"
              >
                Play Again
              </button>
            </div>
          )}

          {/* 3-Level Socratic Hint in Sparring */}
          <button
            type="button"
            onClick={handleSocraticHint}
            disabled={thinking || Boolean(gameOverText) || hintLevel >= 3}
            className="w-full py-2.5 px-4 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-45 border border-amber-400/40 text-amber-200 font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Lightbulb className="w-4 h-4 text-amber-300" />
            <span>
              {hintLevel === 0 && 'Socratic Hint 1: Nudge Zone'}
              {hintLevel === 1 && 'Socratic Hint 2: Ask Coach Question'}
              {hintLevel === 2 && 'Socratic Hint 3: Reveal Best Move'}
              {hintLevel >= 3 && 'Best Move Arrow Active'}
            </span>
          </button>

          {hintLevel >= 1 && hintData && (
            <div className="rounded-xl bg-slate-900/80 border border-slate-700/70 p-3 space-y-1.5 text-xs">
              <div className="text-cyan-200">
                <strong className="font-mono-num uppercase">Nudge:</strong> Focus on{' '}
                {hintData.nudgeSq.join(' → ')}.
              </div>
              {hintLevel >= 2 && (
                <div className="text-amber-200 pt-1 border-t border-slate-800">
                  <strong className="font-mono-num uppercase">Question:</strong> {hintData.question}
                </div>
              )}
              {hintLevel >= 3 && (
                <div className="text-emerald-200 pt-1 border-t border-slate-800">
                  <strong className="font-mono-num uppercase">Reveal:</strong> {hintData.reason}
                </div>
              )}
            </div>
          )}
        </div>

        {/* AI Personality Selector */}
        <div className="glass-panel rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display font-bold text-sm text-white">Sparring Personalities</h3>
            <div className="flex rounded-lg bg-slate-900/90 p-0.5 border border-slate-700/70 text-[11px]">
              {['w', 'b'].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => startNewGame(selectedBotId, c)}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                    playerColor === c
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Play {c === 'w' ? 'White' : 'Black'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            {SPARRING_BOTS.map((b) => {
              const active = b.id === selectedBotId;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => startNewGame(b.id, playerColor)}
                  className={`w-full p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    active
                      ? 'bg-cyan-500/15 border-cyan-400/70'
                      : 'bg-slate-900/70 border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-display font-bold text-sm text-white">{b.name}</span>
                      <span className="text-xs text-slate-400">{b.title}</span>
                    </div>
                    <span className="text-[11px] font-mono-num text-cyan-300 font-bold">
                      {b.elo} Elo
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 mt-1">{b.tagline}</p>
                  <div className="mt-1.5 text-[11px] text-emerald-300 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>Punish: {b.blindSpot}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
