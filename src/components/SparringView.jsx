import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  Bot,
  Cpu,
  Eye,
  Lightbulb,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Undo2,
} from 'lucide-react';
import { SPARRING_BOTS } from '../data/sparringData';
import { ChessBoard } from './ChessBoard';
import { FloatingControlPill } from './FloatingControlPill';
import { InspectorSheet } from './InspectorSheet';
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
  const [historySnapshots, setHistorySnapshots] = useState([]);
  const [moveLog, setMoveLog] = useState([]);
  const [lastMove, setLastMove] = useState(null);
  const [thinking, setThinking] = useState(false);
  const [engineMode, setEngineMode] = useState(stockfishBridge.mode);
  const [evalState, setEvalState] = useState({ cp: 0, mateIn: null });
  const [coachFeed, setCoachFeed] = useState({
    tone: 'neutral',
    text: 'Follow your Opening Compass: control the center, develop pieces, and castle.',
  });
  const [botLine, setBotLine] = useState(SPARRING_BOTS[0].taunts.opening);
  const [hintLevel, setHintLevel] = useState(0);
  const [hintData, setHintData] = useState(null);
  const [callout, setCallout] = useState(null);
  const [shakeType, setShakeType] = useState(null);
  const [gameOverText, setGameOverText] = useState(null);
  const [swingBurst, setSwingBurst] = useState(null);
  const [botReactionTone, setBotReactionTone] = useState('normal');
  const [inspectorOpen, setInspectorOpen] = useState(false);

  const bot = useMemo(
    () => SPARRING_BOTS.find((b) => b.id === selectedBotId) || SPARRING_BOTS[0],
    [selectedBotId]
  );

  const mountedRef = useRef(true);
  const sessionRef = useRef(0);
  const timersRef = useRef([]);

  const clearTimers = () => {
    for (const t of timersRef.current) clearTimeout(t);
    timersRef.current = [];
  };

  useEffect(() => {
    mountedRef.current = true;
    const unsub = stockfishBridge.onStatusChange(({ mode }) => {
      if (mountedRef.current) setEngineMode(mode);
    });
    stockfishBridge.init();
    return () => {
      mountedRef.current = false;
      clearTimers();
      unsub();
    };
  }, []);

  const xray = useMemo(() => (xrayEnabled ? computeXRayAnalysis(fen) : null), [fen, xrayEnabled]);

  const triggerCallout = (text, tone = 'cyan') => {
    setCallout({ id: Date.now() + Math.random(), text, tone });
  };

  const triggerShake = (type) => {
    setShakeType(type);
    timersRef.current.push(setTimeout(() => mountedRef.current && setShakeType(null), 320));
  };

  const updateEvalWithSwingCheck = useCallback(
    (nextCp, nextMate, prevCp) => {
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
        timersRef.current.push(setTimeout(() => mountedRef.current && setSwingBurst(null), 850));
      }
    },
    [playerColor]
  );

  const checkGameEnd = (chessObj) => {
    if (!chessObj.isGameOver()) return false;
    if (chessObj.isCheckmate()) {
      const winner = chessObj.turn() === 'w' ? 'b' : 'w';
      const playerWon = winner === playerColor;
      setGameOverText(
        playerWon
          ? `Checkmate — you dismantled ${bot.name}.`
          : `Checkmate — ${bot.name} caught your King.`
      );
      if (playerWon) {
        soundEngine.playVictory();
        triggerCallout('Victory', 'cyan');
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
    setGameOverText('Game drawn — stalemate or insufficient material.');
    return true;
  };

  const runBotMove = async (
    currentFen,
    activeBot,
    prevEvalCp,
    colorOverride = playerColor,
    sid = sessionRef.current,
    startedAt = Date.now()
  ) => {
    setThinking(true);
    const botWasInCheck = new Chess(currentFen).isCheck();
    const minThinkMs = 820 + Math.min(350, Math.max(0, Math.round((activeBot.elo - 700) * 0.25)));
    try {
      const res = await stockfishBridge.analyze(currentFen, {
        depth: activeBot.depth,
        movetime: activeBot.movetime,
        skillLevel: activeBot.skillLevel,
        multiPv: 3,
        personality: activeBot.personality,
      });

      const remainingWait = Math.max(0, minThinkMs - (Date.now() - startedAt));
      if (remainingWait > 0) {
        await new Promise((resolve) => {
          timersRef.current.push(setTimeout(resolve, remainingWait));
        });
      }

      if (!mountedRef.current || sessionRef.current !== sid) return;
      const chess = new Chess(currentFen);
      if (chess.isGameOver() || !res.bestMove) {
        setThinking(false);
        return;
      }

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
        setLastMove({ from: moveObj.from, to: moveObj.to, san: moveObj.san });
        setMoveLog((prev) => [...prev, moveObj.san]);
        updateEvalWithSwingCheck(res.evalCp ?? prevEvalCp, res.mateIn ?? null, prevEvalCp);

        const afterBotXray = computeXRayAnalysis(nextFen);
        const oppHanging = afterBotXray.undefended.find(
          (u) => u.color !== colorOverride && u.severity === 'critical'
        );
        const playerHungHeavy = afterBotXray.undefended.find(
          (u) => u.color === colorOverride && u.severity === 'critical' && (u.type === 'q' || u.type === 'r')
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
            text: `${activeBot.name} left a piece exposed on ${oppHanging.square} — punish it.`,
          });
        }

        checkGameEnd(chess);
      }
    } finally {
      if (mountedRef.current && sessionRef.current === sid) setThinking(false);
    }
  };

  const startNewGame = useCallback(
    (botId = selectedBotId, color = playerColor) => {
      clearTimers();
      const sid = ++sessionRef.current;
      const chosenBot = SPARRING_BOTS.find((b) => b.id === botId) || SPARRING_BOTS[0];
      const initialFen = chosenBot.recommendedStartFen;
      setSelectedBotId(botId);
      setPlayerColor(color);
      setFen(initialFen);
      setHistorySnapshots([]);
      setMoveLog([]);
      setLastMove(null);
      setThinking(false);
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
      setInspectorOpen(false);

      if (color === 'b') {
        runBotMove(initialFen, chosenBot, 0, color, sid);
      }
    },
    [selectedBotId, playerColor]
  );

  const handleMoveAttempt = async ({ from, to, promotion }) => {
    if (thinking || gameOverText) return;

    const chess = new Chess(fen);
    if (chess.turn() !== playerColor) return;

    const sid = sessionRef.current;
    const turnStartedAt = Date.now();
    const prevSnapshot = { fen, evalCp: evalState.cp, lastMove, moveCount: moveLog.length };
    let moveObj;
    try {
      moveObj = chess.move({ from, to, promotion });
    } catch {
      return;
    }
    if (!moveObj) return;

    const nextFen = chess.fen();
    setHistorySnapshots((prev) => [...prev, prevSnapshot]);
    setMoveLog((prev) => [...prev, moveObj.san]);
    setFen(nextFen);
    setLastMove({ from: moveObj.from, to: moveObj.to, san: moveObj.san });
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

    setThinking(true);
    const evalAfter = await stockfishBridge.analyze(nextFen, {
      depth: 8,
      movetime: 240,
      skillLevel: 20,
      multiPv: 1,
    });

    if (!mountedRef.current || sessionRef.current !== sid) return;
    const cpAfter = evalAfter.evalCp ?? evalState.cp;
    updateEvalWithSwingCheck(cpAfter, evalAfter.mateIn ?? null, prevSnapshot.evalCp);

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
      triggerCallout('Blunder Alert', 'danger');
      broadcastEngine.announceBlunder(human.headline);
      if (human.category) onLogBlunder(human.category);
    } else if (human.tone === 'brilliant') {
      triggerCallout('Sharp Move', 'cyan');
      broadcastEngine.announceBreakthrough(human.headline);
      onAwardXp(15);
    }

    await runBotMove(nextFen, bot, cpAfter, playerColor, sid, turnStartedAt);
  };

  const handleRewind = useCallback(() => {
    if (thinking || historySnapshots.length === 0) return;
    clearTimers();
    sessionRef.current += 1;
    soundEngine.playRewind();
    const last = historySnapshots[historySnapshots.length - 1];
    setHistorySnapshots((prev) => prev.slice(0, -1));
    setMoveLog((prev) => prev.slice(0, last.moveCount));
    setFen(last.fen);
    setLastMove(last.lastMove);
    setEvalState({ cp: last.evalCp, mateIn: null });
    setGameOverText(null);
    setHintLevel(0);
    setHintData(null);
    setCoachFeed({
      tone: 'neutral',
      text: 'Rewound. Scan with X-Ray and pick a stronger candidate.',
    });
  }, [thinking, historySnapshots]);

  const handleSocraticHint = useCallback(async () => {
    if (thinking || gameOverText) return;
    soundEngine.playHint();

    if (hintData && hintLevel < 3) {
      setHintLevel((l) => l + 1);
      return;
    }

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

    let question = `What does moving your ${pName} from ${from} achieve for activity or King safety?`;
    let reason = `Play ${analysis.candidates?.[0]?.san || `${from}-${to}`} to seize the initiative.`;

    if (targetPiece) {
      question = `Is the enemy ${pieceNames[targetPiece.type]} on ${to} properly defended?`;
      reason = `Strike on ${to} (${analysis.candidates?.[0]?.san || `${from}x${to}`}) to cash in on pressure.`;
    } else if ((to === 'g1' || to === 'c1' || to === 'g8' || to === 'c8') && piece?.type === 'k') {
      question = 'Is your King still in the center while files are opening?';
      reason = 'Castle now to shelter your King and activate your Rook.';
    }

    setHintData({
      nudgeSq: [from, to],
      question,
      arrow: { from, to, color: 'emerald' },
      reason,
    });
    setHintLevel(1);
  }, [thinking, gameOverText, hintData, hintLevel, fen]);

  // Global keyboard shortcuts: Cmd/Ctrl+Z (Undo), H (Hint), R (Rematch)
  useEffect(() => {
    const onUndo = () => handleRewind();
    const onHint = () => handleSocraticHint();
    const onReset = () => startNewGame(selectedBotId, playerColor);
    window.addEventListener('protocol:undo', onUndo);
    window.addEventListener('protocol:hint', onHint);
    window.addEventListener('protocol:reset', onReset);
    return () => {
      window.removeEventListener('protocol:undo', onUndo);
      window.removeEventListener('protocol:hint', onHint);
      window.removeEventListener('protocol:reset', onReset);
    };
  }, [handleRewind, handleSocraticHint, startNewGame, selectedBotId, playerColor]);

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

  const playerAdvantagePct = useMemo(() => {
    const mult = playerColor === 'w' ? 1 : -1;
    const pCp = (evalState.cp ?? 0) * mult;
    if (evalState.mateIn) {
      return evalState.mateIn * mult > 0 ? 96 : 4;
    }
    return Math.max(6, Math.min(94, 50 + Math.tanh(pCp / 420) * 44));
  }, [evalState, playerColor]);

  const mult = playerColor === 'w' ? 1 : -1;
  const pCp = (evalState.cp ?? 0) * mult;
  const bigAdvantage = Math.abs(pCp) >= 300 || Boolean(evalState.mateIn);
  const playerCrushing = pCp >= 300 || (evalState.mateIn && evalState.mateIn * mult > 0);
  const rivalCrushing = pCp <= -300 || (evalState.mateIn && evalState.mateIn * mult < 0);

  const dockItems = [
    {
      id: 'undo',
      label: 'Undo',
      icon: Undo2,
      disabled: thinking || historySnapshots.length === 0,
      title: 'Rewind last move (Cmd/Ctrl+Z)',
      onClick: handleRewind,
    },
    {
      id: 'hint',
      label: hintLevel === 0 ? 'Hint' : hintLevel === 1 ? 'Question' : hintLevel === 2 ? 'Reveal' : 'Revealed',
      icon: Lightbulb,
      active: hintLevel > 0,
      disabled: thinking || Boolean(gameOverText) || hintLevel >= 3,
      title: 'Coach Socratic Hint (H)',
      onClick: handleSocraticHint,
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
      id: 'rematch',
      label: 'Rematch',
      icon: RotateCcw,
      title: 'Start fresh sparring game (R)',
      onClick: () => startNewGame(selectedBotId, playerColor),
    },
    {
      id: 'coach',
      label: 'Rivals & Log',
      icon: SlidersHorizontal,
      active: inspectorOpen,
      title: 'Switch AI Rival, Color, or inspect Move List',
      onClick: () => setInspectorOpen(true),
    },
  ];

  return (
    <div className="max-w-[600px] mx-auto flex flex-col gap-3">
      {/* Compact Rival + Whisper-Thin Eval Header (Matte Card) */}
      <div className="matte-card rounded-[24px] p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-full bg-[var(--accent-tint)] text-[var(--accent-text)] flex items-center justify-center shrink-0">
              <Bot className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display font-semibold text-base text-[var(--text-primary)] truncate">
                  {bot.name} · {bot.title}
                </h2>
                <span className="font-mono-num text-[11px] text-[var(--accent-text)] font-semibold">
                  ~{bot.elo} Elo
                </span>
              </div>
              <p
                className={`text-xs truncate ${
                  botReactionTone === 'shocked'
                    ? 'text-[var(--danger-text)]'
                    : botReactionTone === 'taunt'
                      ? 'text-[var(--warning-text)]'
                      : 'text-[var(--text-secondary)]'
                }`}
              >
                “{botLine}”
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setInspectorOpen(true)}
            className="min-h-[44px] px-3.5 rounded-full matte-inset hover:border-[var(--accent)] text-xs font-medium text-[var(--text-primary)] flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Cpu className="w-3.5 h-3.5 text-[var(--success-text)]" />
            <span>{engineMode === 'stockfish-19' ? 'SF-19 WASM' : 'JS Engine'}</span>
          </button>
        </div>

        {/* Whisper-thin 4px Momentum Eval Bar */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span
              className={`font-medium font-mono-num ${
                playerCrushing
                  ? 'text-[var(--success-text)]'
                  : rivalCrushing
                    ? 'text-[var(--danger-text)]'
                    : 'text-[var(--text-secondary)]'
              }`}
            >
              {formatHumanEval(evalState.cp, evalState.mateIn, playerColor)}
            </span>
            <div className="flex items-center gap-2">
              {lastMove?.san && (
                <span className="px-2 py-0.5 rounded-full bg-[var(--warning-tint)] text-[var(--warning-text)] font-mono-num font-semibold">
                  Last: {lastMove.san} ({lastMove.from}→{lastMove.to})
                </span>
              )}
              {thinking && (
                <span className="font-mono-num text-[var(--accent-text)] animate-pulse">
                  {bot.name} thinking…
                </span>
              )}
            </div>
          </div>

          <div className="relative h-1.5 rounded-full overflow-visible bg-[var(--surface-elevated)]">
            <div className="w-full h-full rounded-full overflow-hidden flex">
              <div
                className="h-full spring-transition transition-all duration-300"
                style={{
                  width: `${playerAdvantagePct}%`,
                  backgroundColor: rivalCrushing ? '#FF453A' : playerCrushing ? '#30D158' : '#0A84FF',
                }}
              />
            </div>

            {(bigAdvantage || swingBurst) && (
              <svg
                viewBox="0 0 100 12"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                <polyline
                  points="47,1 50,6 49,9 52,11"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="1.2"
                  className="animate-crack"
                />
              </svg>
            )}
          </div>
        </div>

        {/* 1-Line Coach Translation */}
        <p
          className={`text-sm leading-snug ${
            coachFeed.tone === 'blunder'
              ? 'text-[var(--danger-text)] font-medium'
              : coachFeed.tone === 'brilliant' || coachFeed.tone === 'great'
                ? 'text-[var(--success-text)] font-medium'
                : 'text-[var(--text-primary)]'
          }`}
        >
          {coachFeed.text}
        </p>
      </div>

      {/* Hero Chessboard */}
      <div className="w-full max-w-[560px] mx-auto">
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

      {/* Floating Liquid Glass Dock */}
      <div className="flex justify-center">
        <FloatingControlPill items={dockItems} />
      </div>

      {/* Game Over / Progressive Hint Disclosure */}
      {gameOverText && (
        <div className="matte-card rounded-[20px] p-4 border-[var(--accent-border)] flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm font-semibold text-[var(--text-primary)]">{gameOverText}</span>
          <button
            type="button"
            onClick={() => startNewGame(selectedBotId, playerColor)}
            className="min-h-[44px] px-4 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-medium text-xs cursor-pointer"
          >
            Play Again
          </button>
        </div>
      )}

      {hintLevel >= 1 && hintData && (
        <div className="matte-card rounded-[20px] p-4 space-y-2 text-xs">
          <div>
            <strong className="font-mono-num uppercase text-[var(--accent-text)]">Nudge · </strong>
            <span className="text-[var(--text-primary)]">
              Focus on {hintData.nudgeSq.join(' → ')}.
            </span>
          </div>
          {hintLevel >= 2 && (
            <div className="pt-2 border-t border-[var(--border-hairline)]">
              <strong className="font-mono-num uppercase text-[var(--warning-text)]">Question · </strong>
              <span className="text-[var(--text-primary)]">{hintData.question}</span>
            </div>
          )}
          {hintLevel >= 3 && (
            <div className="pt-2 border-t border-[var(--border-hairline)]">
              <strong className="font-mono-num uppercase text-[var(--success-text)]">Reveal · </strong>
              <span className="text-[var(--text-primary)]">{hintData.reason}</span>
            </div>
          )}
        </div>
      )}

      {/* Slide-Over Inspector Sheet: 5 Personalities + Color + Move List */}
      <InspectorSheet
        isOpen={inspectorOpen}
        onClose={() => setInspectorOpen(false)}
        title="Sparring Coach & Rivals"
        subtitle="Each persona carries predictable strategic blind spots."
        badge={`${bot.name} · ${bot.elo} Elo`}
      >
        <div className="flex items-center justify-between gap-2 matte-card rounded-[14px] p-2">
          <span className="text-xs font-medium text-[var(--text-secondary)] pl-2">Your Side</span>
          <div className="grid grid-cols-2 gap-1">
            {['w', 'b'].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => startNewGame(selectedBotId, c)}
                className={`min-h-[44px] px-3 rounded-[10px] text-xs font-medium cursor-pointer ${
                  playerColor === c
                    ? 'bg-[var(--accent)] text-white'
                    : 'matte-inset text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {c === 'w' ? 'White' : 'Black'}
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
                className={`w-full min-h-[44px] p-3.5 rounded-[16px] border text-left spring-transition transition-all cursor-pointer ${
                  active
                    ? 'bg-[var(--accent-tint)] border-[var(--accent-border)]'
                    : 'matte-card hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-display font-semibold text-sm text-[var(--text-primary)]">
                      {b.name}
                    </span>
                    <span className="text-xs text-[var(--text-secondary)]">{b.title}</span>
                  </div>
                  <span className="text-xs font-mono-num text-[var(--accent-text)] font-semibold">
                    {b.elo} Elo
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-1">{b.tagline}</p>
                <div className="mt-1.5 text-xs text-[var(--success-text)] flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>{b.blindSpot}</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Collapsible Move History */}
        <div className="matte-card rounded-[16px] p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--text-primary)]">Move History</span>
            <span className="font-mono-num text-[var(--text-muted)]">{moveLog.length} ply</span>
          </div>
          {moveLog.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No moves played yet.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5 font-mono-num text-xs text-[var(--text-primary)]">
              {moveLog.map((san, idx) => (
                <span key={`${san}-${idx}`} className="px-2 py-0.5 rounded matte-inset">
                  {idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ` : ''}
                  {san}
                </span>
              ))}
            </div>
          )}
        </div>
      </InspectorSheet>
    </div>
  );
}
