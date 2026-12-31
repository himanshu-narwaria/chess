import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpDown, BellRing, ChartNoAxesColumn, Flag, Lightbulb, Plus, Undo2 } from 'lucide-react';
import { Chess } from 'chess.js';
import { SPARRING_BOTS } from '../data/sparringData';
import { computeXRayAnalysis, formatHumanEval, translateMoveFeedback } from '../engine/chessAnalytics';
import { getMaterial, getResult, replayGame } from '../engine/game';
import { winLoss, winPercent } from '../engine/gameReview';
import { stockfishBridge } from '../engine/stockfishBridge';
import { broadcastEngine } from '../utils/broadcastEngine';
import { soundEngine } from '../utils/soundEngine';
import { ChessBoard } from './ChessBoard';
import { ChessPiece } from './ChessPiece';
import { MenuRow, Message, PlayShell, ResultPanel } from './PlayShell';

const PIECES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const RESULT_TITLES = { win: 'You won', loss: 'You lost', draw: 'Draw' };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Name, captured pieces and one status line. The same strip serves both players. */
function PlayerStrip({ name, rating, line, captured, enemyColor, lead, live }) {
  return (
    <div className="flex items-center gap-3 min-h-[44px]">
      <div className="flex-1 min-w-0">
        <p className="text-[15px] font-semibold text-[var(--text-primary)] leading-tight">
          {name}
          {rating && <span className="ml-1.5 font-normal text-[var(--text-secondary)] font-mono-num">{rating}</span>}
        </p>
        {line && (
          <p aria-live={live ? 'polite' : undefined} className="text-[13px] leading-tight text-[var(--text-secondary)] line-clamp-2">
            {line}
          </p>
        )}
      </div>
      <div className="flex items-center shrink-0" aria-label={captured.length ? `${name} captured ${captured.length} pieces` : undefined}>
        {captured.map((type, i) => (
          <span key={i} className={`w-[18px] h-[18px] ${i > 0 ? (captured[i - 1] === type ? '-ml-[11px]' : '-ml-[4px]') : ''}`}>
            <ChessPiece type={type} color={enemyColor} />
          </span>
        ))}
        {lead > 0 && <span className="ml-1 text-[13px] font-mono-num text-[var(--text-secondary)]">+{lead}</span>}
      </div>
    </div>
  );
}

export function SparringView({
  state,
  setState,
  onAwardXp,
  onLogBlunder,
  onIncrementQuest,
  onRematch,
  onNewGame,
  onReview,
  onBack,
}) {
  const { game, xrayOn, showEval, blunderAlerts, boardTheme } = state;
  const playerColor = game.color;
  const botColor = playerColor === 'w' ? 'b' : 'w';
  const bot = useMemo(() => SPARRING_BOTS.find((b) => b.id === game.botId), [game.botId]);
  const result = game.result;

  // One chess.js instance holds the full game, so repetition and undo stay correct
  const chessRef = useRef(null);
  if (!chessRef.current) chessRef.current = replayGame(game.moves);

  const [history, setHistory] = useState(() => chessRef.current.history({ verbose: true }));
  const [fen, setFen] = useState(() => chessRef.current.fen());
  const [orientation, setOrientation] = useState(playerColor);
  const [thinking, setThinking] = useState(false);
  const [evalState, setEvalState] = useState({ cp: 0, mateIn: null });
  const [message, setMessage] = useState(null);
  const [botLine, setBotLine] = useState(history.length ? null : bot.taunts.opening);
  const [hint, setHint] = useState(null); // { from, to, question, reason, level }
  const [confirmResign, setConfirmResign] = useState(false);

  // Bumping the turn id makes any engine reply still on its way stale
  const turnRef = useRef(0);
  const evalRef = useRef({ fen: null, promise: null });
  const rewardedPlies = useRef(new Set());
  const scoredRef = useRef(Boolean(result)); // a game counts once

  const lastMove = history[history.length - 1] || null;
  const playerHasMoved = history.some((m) => m.color === playerColor);
  const material = useMemo(() => getMaterial(fen), [fen]);
  const xray = useMemo(() => (xrayOn ? computeXRayAnalysis(fen) : null), [fen, xrayOn]);

  /** Shared by move feedback and hints, so asking for a hint is instant. */
  const evaluatePosition = useCallback((position) => {
    if (evalRef.current.fen !== position) {
      evalRef.current = {
        fen: position,
        promise: stockfishBridge.analyze(position, { depth: 12, movetime: 260, skillLevel: 20, multiPv: 1 }),
      };
    }
    return evalRef.current.promise;
  }, []);

  const syncBoard = useCallback(() => {
    const chess = chessRef.current;
    setFen(chess.fen());
    setHistory(chess.history({ verbose: true }));
    setState((prev) => ({ ...prev, game: { ...prev.game, moves: chess.history() } }));
  }, [setState]);

  const finishGame = useCallback(
    (finalResult) => {
      if (scoredRef.current) return;
      scoredRef.current = true;
      turnRef.current += 1;
      setThinking(false);
      setMessage(null);
      setHint(null);
      const { outcome } = finalResult;
      if (outcome === 'win') {
        soundEngine.playVictory();
        onAwardXp(150);
      } else if (outcome === 'loss') {
        soundEngine.playDefeat();
      }
      setState((prev) => {
        const stats = prev.sparringStats;
        const tally = { win: 'wins', loss: 'losses', draw: 'draws' }[outcome];
        return {
          ...prev,
          game: { ...prev.game, result: finalResult },
          sparringStats: {
            ...stats,
            gamesPlayed: stats.gamesPlayed + 1,
            [tally]: stats[tally] + 1,
            beaten: outcome === 'win' && !stats.beaten.includes(bot.id) ? [...stats.beaten, bot.id] : stats.beaten,
          },
        };
      });
    },
    [bot.id, onAwardXp, setState]
  );

  const playMoveSound = (move) => {
    if (chessRef.current.isCheck()) soundEngine.playCheck();
    else if (move.captured) soundEngine.playCapture();
    else soundEngine.playMove();
  };

  const playBotTurn = async (turnId, startedAt = Date.now()) => {
    const chess = chessRef.current;
    const wasInCheck = chess.isCheck();
    const minThinkMs = 820 + Math.min(350, Math.max(0, Math.round((bot.elo - 700) * 0.25)));
    setThinking(true);

    const res = await stockfishBridge.analyze(chess.fen(), {
      depth: bot.depth,
      movetime: bot.movetime,
      skillLevel: bot.skillLevel,
      multiPv: 3,
      personality: bot.personality,
    });
    await sleep(Math.max(0, minThinkMs - (Date.now() - startedAt)));
    if (turnRef.current !== turnId) return;
    setThinking(false);

    // No answer from the engine must not leave the game stuck on the rival's turn
    let uci = res.bestMove || chess.moves({ verbose: true })[0].lan;
    const second = res.candidates?.[1];
    if (bot.elo <= 1100 && second && Math.random() < 0.28 && Math.abs((second.score ?? 0) - (res.evalCp ?? 0)) < 110) {
      uci = second.uci;
    }
    const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    syncBoard();
    playMoveSound(move);

    const { undefended } = computeXRayAnalysis(chess.fen());
    const botHanging = undefended.find((u) => u.color === botColor && u.severity === 'critical' && u.type !== 'p');
    const playerHanging = undefended.find(
      (u) => u.color === playerColor && u.severity === 'critical' && (u.type === 'q' || u.type === 'r')
    );
    if (botHanging) setBotLine(bot.taunts.blundered);
    else if (chess.isCheck()) setBotLine(bot.taunts.check);
    else if (playerHanging) setBotLine(bot.events.playerHungHeavy);
    else if (wasInCheck) setBotLine(bot.events.survivedCheck);
    else if (move.captured) setBotLine(bot.taunts.capture);

    const ended = getResult(chess, playerColor);
    if (ended) finishGame(ended);
  };

  // Resume: let the rival reply, or settle a game that ended as the app closed
  useEffect(() => {
    stockfishBridge.init();
    const chess = chessRef.current;
    if (!result) {
      const ended = getResult(chess, playerColor);
      if (ended) finishGame(ended);
      else if (chess.turn() === botColor) playBotTurn(++turnRef.current);
    }
    return () => {
      turnRef.current += 1;
    };
    // Runs once per game: the view is keyed by game id
  }, []);

  // On the player's turn, evaluate quietly in the background
  useEffect(() => {
    if (result || fen.split(' ')[1] !== playerColor) return;
    evaluatePosition(fen).then((res) => {
      if (evalRef.current.fen === fen) setEvalState({ cp: res.evalCp ?? 0, mateIn: res.mateIn ?? null });
    });
  }, [fen, result, playerColor, evaluatePosition]);

  const takeBack = useCallback(() => {
    const chess = chessRef.current;
    const lastOwn = chess.history({ verbose: true }).findLastIndex((m) => m.color === playerColor);
    if (lastOwn < 0 || result) return;
    turnRef.current += 1;
    soundEngine.playRewind();
    while (chess.history().length > lastOwn) chess.undo();
    syncBoard();
    setThinking(false);
    setMessage(null);
    setHint(null);
  }, [playerColor, result, syncBoard]);

  const handleMove = async ({ from, to, promotion }) => {
    const chess = chessRef.current;
    if (result || chess.turn() !== playerColor) return;

    const fenBefore = chess.fen();
    const beforePromise = evaluatePosition(fenBefore);
    let move;
    try {
      move = chess.move({ from, to, promotion });
    } catch {
      return;
    }

    const turnId = ++turnRef.current;
    const startedAt = Date.now();
    const ply = chess.history().length;
    syncBoard();
    playMoveSound(move);
    setMessage(null);
    setHint(null);
    onIncrementQuest('sparringMoves');
    setState((prev) => ({
      ...prev,
      sparringStats: { ...prev.sparringStats, totalMoves: prev.sparringStats.totalMoves + 1 },
    }));

    const ended = getResult(chess, playerColor);
    if (ended) {
      finishGame(ended);
      return;
    }

    setThinking(true);
    const fenAfter = chess.fen();
    const [before, after] = await Promise.all([
      beforePromise,
      stockfishBridge.analyze(fenAfter, { depth: 10, movetime: 240, skillLevel: 20, multiPv: 1 }),
    ]);
    if (turnRef.current !== turnId) return;

    const cpBefore = before.evalCp ?? 0;
    const cpAfter = after.evalCp ?? cpBefore;
    setEvalState({ cp: cpAfter, mateIn: after.mateIn ?? null });

    const feedback = translateMoveFeedback({
      fenBefore,
      fenAfter,
      move,
      playerColor,
      evalBeforeCp: cpBefore,
      evalAfterCp: cpAfter,
    });
    // Judge by expected score, so shedding material in a won game isn't called a blunder
    if (winLoss(cpBefore, cpAfter, playerColor) >= 20) {
      if (feedback.category) onLogBlunder(feedback.category);
      broadcastEngine.announceBlunder(feedback.headline);
      if (blunderAlerts) setMessage({ tone: 'danger', text: feedback.headline });
    } else if (feedback.tone === 'brilliant' && !rewardedPlies.current.has(ply)) {
      rewardedPlies.current.add(ply);
      broadcastEngine.announceBreakthrough(feedback.headline);
      onAwardXp(15);
    }

    if (move.captured === 'q') setBotLine(bot.events.lostQueen);
    else if (move.captured === 'r') setBotLine(bot.events.lostRook);
    else if (chess.isCheck()) setBotLine(bot.events.playerChecked);

    await playBotTurn(turnId, startedAt);
  };

  const showHint = useCallback(async () => {
    if (result || thinking) return;
    if (hint) {
      setHint((h) => ({ ...h, level: 2 }));
      return;
    }
    const { bestMove } = await evaluatePosition(fen);
    if (!bestMove || chessRef.current.fen() !== fen) return;
    soundEngine.playHint();
    const best = new Chess(fen).move({ from: bestMove.slice(0, 2), to: bestMove.slice(2, 4), promotion: bestMove[4] });
    const piece = PIECES[best.piece];
    let question = `Your ${piece} on ${best.from} has a better square. Where?`;
    if (best.captured) question = `Is their ${PIECES[best.captured]} on ${best.to} properly defended?`;
    else if (best.isKingsideCastle() || best.isQueensideCastle()) question = 'Is your king safe in the center?';
    setHint({ from: best.from, to: best.to, san: best.san, question, level: 1 });
    setMessage(null);
  }, [result, thinking, hint, evaluatePosition, fen]);

  useEffect(() => {
    const onReset = () => result && onRematch();
    window.addEventListener('protocol:undo', takeBack);
    window.addEventListener('protocol:hint', showHint);
    window.addEventListener('protocol:reset', onReset);
    return () => {
      window.removeEventListener('protocol:undo', takeBack);
      window.removeEventListener('protocol:hint', showHint);
      window.removeEventListener('protocol:reset', onReset);
    };
  }, [takeBack, showHint, result, onRematch]);

  const strip = (color) => {
    const isBot = color === botColor;
    const lead = color === 'w' ? material.lead : -material.lead;
    let line = null;
    if (isBot) line = thinking ? 'Thinking…' : botLine ? `“${botLine}”` : bot.title;
    else if (showEval) line = formatHumanEval(evalState.cp, evalState.mateIn, playerColor);
    return (
      <PlayerStrip
        name={isBot ? bot.name : 'You'}
        rating={isBot ? bot.elo : null}
        line={line}
        live={isBot}
        captured={material.captured[color]}
        enemyColor={color === 'w' ? 'b' : 'w'}
        lead={lead}
      />
    );
  };
  const topColor = orientation === 'w' ? 'b' : 'w';

  let note = null;
  if (hint) {
    note = <Message>{hint.level === 1 ? hint.question : `Play ${hint.san}.`}</Message>;
  } else if (message) {
    note = (
      <Message tone={message.tone} action={{ label: 'Take back', onClick: takeBack }}>
        {message.text}
      </Message>
    );
  } else if (chessRef.current.isCheck() && !result) {
    note = <Message>Check</Message>;
  }

  const toggle = (key) => () => setState((prev) => ({ ...prev, [key]: !prev[key] }));

  const whiteWin = winPercent(evalState.cp);
  const bottomShare = orientation === 'w' ? whiteWin : 100 - whiteWin;

  return (
    <PlayShell
      title={`Move ${chessRef.current.moveNumber()}`}
      detail={lastMove && `${lastMove.color === playerColor ? 'You' : bot.name} played ${lastMove.san}`}
      onBack={onBack}
      top={strip(topColor)}
      bottom={strip(orientation)}
      board={
        <div className="relative">
          <ChessBoard
            fen={fen}
            orientation={orientation}
            themeId={boardTheme}
            interactive={!thinking && !result}
            allowedColor={playerColor}
            lastMove={lastMove}
            pulses={hint ? [{ square: hint.from, color: 'cyan' }] : []}
            arrows={hint?.level === 2 ? [{ from: hint.from, to: hint.to, color: 'emerald' }] : []}
            xray={xray}
            xrayEnabled={xrayOn}
            onMoveAttempt={handleMove}
          />
          {showEval && (
            <div
              className="eval-bar"
              role="img"
              aria-label={formatHumanEval(evalState.cp, evalState.mateIn, playerColor)}
              data-bottom={orientation}
            >
              <div style={{ height: `${bottomShare}%` }} />
            </div>
          )}
        </div>
      }
      message={note}
      actions={[
        { id: 'undo', label: 'Take back', icon: Undo2, onClick: takeBack, disabled: !playerHasMoved },
        {
          id: 'hint',
          label: hint ? 'Show move' : 'Hint',
          icon: Lightbulb,
          onClick: showHint,
          disabled: thinking || hint?.level === 2,
        },
      ]}
      panel={
        result && (
          <ResultPanel
            title={RESULT_TITLES[result.outcome]}
            detail={`${result.reason}, move ${Math.ceil(history.length / 2)}`}
            actions={[
              ...(history.length > 1 ? [{ label: 'Review game', onClick: onReview }] : []),
              { label: 'Rematch', onClick: onRematch },
              { label: 'New rival', onClick: onNewGame },
            ]}
          />
        )
      }
      menu={(close) => (
        <>
          {!result && (
            <>
              <MenuRow
                icon={BellRing}
                label="Blunder alerts"
                detail="Warns you right after a big mistake"
                checked={blunderAlerts}
                onClick={toggle('blunderAlerts')}
              />
              <MenuRow
                icon={ChartNoAxesColumn}
                label="Evaluation bar"
                detail="Who’s ahead, live"
                checked={showEval}
                onClick={toggle('showEval')}
              />
            </>
          )}
          <MenuRow
            icon={ArrowUpDown}
            label="Flip board"
            onClick={() => {
              setOrientation((o) => (o === 'w' ? 'b' : 'w'));
              close();
            }}
          />
          <MenuRow icon={Plus} label="New game" onClick={onNewGame} />
          {!result && playerHasMoved && (
            <MenuRow
              icon={Flag}
              danger
              label={confirmResign ? 'Resign this game?' : 'Resign'}
              detail={confirmResign ? 'Tap again to confirm.' : null}
              onClick={() => {
                if (!confirmResign) {
                  setConfirmResign(true);
                  return;
                }
                close();
                finishGame({ outcome: 'loss', reason: 'by resignation' });
              }}
            />
          )}
        </>
      )}
    />
  );
}
