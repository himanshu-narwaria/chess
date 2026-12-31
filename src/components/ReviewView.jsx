import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpDown, Lightbulb, RotateCcw, Search, SkipForward } from 'lucide-react';
import { Chess } from 'chess.js';
import { SPARRING_BOTS } from '../data/sparringData';
import { computeXRayAnalysis } from '../engine/chessAnalytics';
import { SAMPLE_PGN, reviewGame, winPercent } from '../engine/gameReview';
import { soundEngine } from '../utils/soundEngine';
import { ChessBoard } from './ChessBoard';
import { MenuRow, Message, PlayShell, ResultPanel, ScreenHeader } from './PlayShell';
import { SetupScreen } from './SetupScreen';

const LABELS = { blunder: 'Blunder', mistake: 'Mistake', inaccuracy: 'Inaccuracy' };
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** White's winning chances over the game. Click or drag to jump to a move. */
function EvalGraph({ positions, mistakes, ply, onSeek }) {
  const last = positions.length - 1;
  const x = (i) => (last ? (i / last) * 100 : 0);
  const y = (i) => 100 - winPercent(positions[i].cp);
  const line = positions.map((_, i) => `${x(i).toFixed(2)},${y(i).toFixed(2)}`).join(' ');

  const seek = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    onSeek(Math.round(Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)) * last));
  };

  return (
    <div
      className="eval-graph"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        seek(e);
      }}
      onPointerMove={(e) => e.buttons && seek(e)}
      role="img"
      aria-label="White’s winning chances across the game"
    >
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <polygon points={`0,100 ${line} 100,100`} fill="var(--graph-white)" />
        <line x1="0" x2="100" y1="50" y2="50" stroke="var(--border-strong)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      </svg>
      {mistakes.map((m) => (
        <span
          key={m.ply}
          className="eval-dot"
          data-label={m.label}
          title={`${m.moveNumber}. ${m.san}: ${LABELS[m.label]}`}
          style={{ left: `${x(m.ply)}%`, top: `${y(m.ply)}%` }}
        />
      ))}
      <span className="eval-cursor" style={{ left: `${x(ply)}%` }} />
    </div>
  );
}

export function ReviewView({ state, autoStart, boardTheme, xrayEnabled, onAwardXp, onLogBlunder }) {
  const finished = state.game?.result && state.game.moves.length > 1 ? state.game : null;
  const rival = SPARRING_BOTS.find((b) => b.id === finished?.botId);

  const [text, setText] = useState('');
  const [progress, setProgress] = useState(null); // { done, total } while analysing
  const [error, setError] = useState(null);
  const [review, setReview] = useState(null);
  const [side, setSide] = useState('w');
  const [flipped, setFlipped] = useState(false);
  const [ply, setPly] = useState(0);
  const [retry, setRetry] = useState(null); // { fen, color, best, fenNow, status, shown }
  const [shake, setShake] = useState(null);
  const [revealed, setRevealed] = useState([]); // plies whose better move they've found or asked for

  const abortRef = useRef(null);
  const timerRef = useRef(null);
  const solvedRef = useRef(new Set());

  const start = async (source, playerSide) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setError(null);
    setProgress({ done: 0, total: 0 });
    try {
      const result = await reviewGame(source, (done, total) => setProgress({ done, total }), {
        signal: controller.signal,
      });
      setReview(result);
      setRevealed([]);
      setSide(playerSide || result.position?.color || 'w');
      setFlipped(false);
      if (result.position) beginRetry(result.position);
      else setPly(result.moves.length);
    } catch (err) {
      if (err.name !== 'AbortError') setError(err.message);
    } finally {
      if (!controller.signal.aborted) setProgress(null);
    }
  };

  const reveal = (shownPly) => setRevealed((prev) => (prev.includes(shownPly) ? prev : [...prev, shownPly]));

  const beginRetry = ({ fen, color, best }) => {
    clearTimeout(timerRef.current);
    setRetry({ fen, color, best, fenNow: fen, status: 'playing', shown: false, lastMove: null });
  };

  // Coming from a finished game: that's the game they want, so don't ask
  useEffect(() => {
    if (autoStart && finished) start({ moves: finished.moves }, finished.color);
    return () => {
      abortRef.current?.abort();
      clearTimeout(timerRef.current);
    };
  }, []);

  const move = review && ply > 0 ? review.moves[ply - 1] : null;
  const mistakes = useMemo(
    () => (review ? review.moves.filter((m) => m.color === side && m.label !== 'good' && m.label !== 'inaccuracy') : []),
    [review, side]
  );
  const nextMistake = mistakes.find((m) => m.ply > ply) || mistakes[0];

  const seek = useCallback(
    (next) => setPly(Math.max(0, Math.min(review?.moves.length || 0, next))),
    [review]
  );

  useEffect(() => {
    if (!review || retry) return undefined;
    const onKey = (e) => {
      // Arrow keys belong to the board while it has focus
      if (document.activeElement?.closest?.('[data-square], [role="dialog"]')) return;
      if (e.key === 'ArrowLeft') seek(ply - 1);
      else if (e.key === 'ArrowRight') seek(ply + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [review, retry, ply, seek]);

  const position = retry ? retry.fenNow : review?.positions[ply]?.fen;
  const xray = useMemo(
    () => (xrayEnabled && position ? computeXRayAnalysis(position) : null),
    [xrayEnabled, position]
  );

  // ---------- 1. Pick a game ----------
  if (!review) {
    if (progress) {
      const share = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;
      return (
        <div className="setup-screen">
          <ScreenHeader
            title="Review"
            onBack={() => {
              abortRef.current?.abort();
              setProgress(null);
            }}
          />
          <div className="pt-24 text-center" role="status">
            <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">Looking at every move</h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)] font-mono-num">
              {progress.total ? `${progress.done} of ${progress.total}` : 'Starting the engine'}
            </p>
            <div className="mt-6 h-1 rounded-full bg-[var(--surface-elevated)] overflow-hidden">
              <div className="h-full bg-[var(--accent)] transition-all" style={{ width: `${share}%` }} />
            </div>
          </div>
        </div>
      );
    }
    return (
      <SetupScreen
        title="Review a game"
        heading="Find where it turned"
        detail="Every move is checked on this device. Nothing is uploaded."
      >
        {finished && (
          <button
            type="button"
            onClick={() => start({ moves: finished.moves }, finished.color)}
            className="primary-button w-full mb-6"
          >
            Review my game against {rival.name}
          </button>
        )}
        <label className="block">
          <span className="block mb-2 text-sm text-[var(--text-secondary)]">
            {finished ? 'Or paste a game from anywhere' : 'Paste a game from anywhere'}
          </span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={6}
            placeholder="PGN or FEN"
            className="w-full rounded-[14px] bg-[var(--surface)] border border-[var(--border-hairline)] p-4 text-[15px] text-[var(--text-primary)] resize-y"
          />
        </label>
        {error && (
          <p role="alert" className="mt-2 text-sm text-[var(--danger-text)]">
            {error}
          </p>
        )}
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => start({ input: text })}
            disabled={!text.trim()}
            className={`flex-1 ${finished ? 'action-button' : 'primary-button'}`}
          >
            Review
          </button>
          <button type="button" onClick={() => start({ input: SAMPLE_PGN })} className="action-button">
            Try a sample
          </button>
        </div>
      </SetupScreen>
    );
  }

  const chooseAnother = () => {
    setReview(null);
    setRetry(null);
  };
  const orientation = flipped ? (side === 'w' ? 'b' : 'w') : side;

  // ---------- 3. Replay a mistake ----------
  if (retry) {
    const leave = () => {
      clearTimeout(timerRef.current);
      setRetry(null);
      if (review.position) chooseAnother();
    };

    const onRetryMove = ({ from, to, promotion }) => {
      if (retry.status !== 'playing') return;
      const chess = new Chess(retry.fen);
      let played;
      try {
        played = chess.move({ from, to, promotion });
      } catch {
        return;
      }
      const solved = played.san === retry.best.san || chess.isCheckmate();
      const next = { ...retry, fenNow: chess.fen(), lastMove: played, played: played.san };
      if (solved) {
        soundEngine.playVictory();
        setRetry({ ...next, status: 'solved' });
        reveal(ply);
        if (!retry.shown && !solvedRef.current.has(retry.fen)) onAwardXp(80);
        solvedRef.current.add(retry.fen);
        return;
      }
      soundEngine.playDefeat();
      setShake('light');
      setRetry({ ...next, status: 'wrong' });
      if (move?.category) onLogBlunder(move.category);
      timerRef.current = setTimeout(() => {
        soundEngine.playRewind();
        setShake(null);
        setRetry((r) => r && { ...r, fenNow: r.fen, lastMove: null, status: 'playing' });
      }, 1100);
    };

    const remaining = mistakes.filter((m) => !solvedRef.current.has(m.fenBefore));
    const following = remaining.find((m) => m.ply > ply) || remaining[0];
    let note = <Message>{retry.color === 'w' ? 'White to move' : 'Black to move'}</Message>;
    if (retry.shown) note = <Message>The move is {retry.best.san}.</Message>;
    else if (retry.played) note = <Message tone="danger">{retry.played} isn’t the best move. Try again.</Message>;

    return (
      <PlayShell
        title={review.position ? 'Find the best move' : 'Find a better move'}
        detail={review.position ? null : `Move ${move.moveNumber}`}
        onBack={leave}
        top={
          <p className="play-prompt">
            {review.position ? 'What would you play here?' : `You played ${move.san}. What was stronger?`}
          </p>
        }
        board={
          <ChessBoard
            fen={retry.fenNow}
            orientation={orientation}
            themeId={boardTheme}
            interactive={retry.status === 'playing'}
            allowedColor={retry.color}
            lastMove={retry.lastMove}
            arrows={
              retry.shown && retry.status === 'playing'
                ? [{ from: retry.best.from, to: retry.best.to, color: 'emerald' }]
                : []
            }
            shakeType={shake}
            xray={xray}
            xrayEnabled={xrayEnabled}
            onMoveAttempt={onRetryMove}
          />
        }
        message={note}
        actions={[
          {
            id: 'show',
            label: 'Show answer',
            icon: Lightbulb,
            onClick: () => {
              setRetry((r) => ({ ...r, shown: true }));
              reveal(ply);
            },
            disabled: retry.shown || retry.status !== 'playing',
          },
        ]}
        panel={
          retry.status === 'solved' && (
            <ResultPanel
              title={`${retry.played} it is`}
              detail={following ? `${plural(remaining.length, 'mistake')} left to fix` : 'Nothing left to fix'}
              actions={[
                ...(following
                  ? [
                      {
                        label: 'Next mistake',
                        onClick: () => {
                          setPly(following.ply);
                          beginRetry({ fen: following.fenBefore, color: following.color, best: following.best });
                        },
                      },
                    ]
                  : []),
                { label: review.position ? 'Review another' : 'Back to review', onClick: leave },
              ]}
            />
          )
        }
      />
    );
  }

  // ---------- 2. Step through the game ----------
  const canRetry = move && mistakes.includes(move);
  // Their own mistake is a puzzle first: don't give the answer away
  const isPuzzle = canRetry && !revealed.includes(ply);
  const showsBest = move && move.label !== 'good' && move.best && !isPuzzle;
  let note;
  if (ply === 0) note = <Message>Starting position</Message>;
  else if (ply === review.moves.length && move.label === 'good') {
    note = (
      <Message>
        {mistakes.length
          ? `${plural(mistakes.length, 'mistake')} worth fixing.`
          : 'No real mistakes. A clean game.'}
      </Message>
    );
  } else if (isPuzzle) {
    note = <Message tone="danger">{LABELS[move.label]}. Can you find better?</Message>;
  } else if (showsBest) {
    note = (
      <Message tone={move.label === 'inaccuracy' ? 'neutral' : 'danger'}>
        {LABELS[move.label]}. {move.best.san} was better.
        {move.reply && ` This allowed ${move.reply}.`}
      </Message>
    );
  } else note = <Message>Good move</Message>;

  return (
    <PlayShell
      title={`Accuracy ${review.accuracy[side] ?? 0}%`}
      detail={move ? `${move.moveNumber}${move.color === 'w' ? '.' : '…'} ${move.san}` : null}
      top={
        <EvalGraph
          positions={review.positions}
          mistakes={mistakes}
          ply={ply}
          onSeek={seek}
        />
      }
      board={
        <ChessBoard
          fen={review.positions[ply].fen}
          orientation={orientation}
          themeId={boardTheme}
          interactive={false}
          lastMove={move}
          arrows={showsBest ? [{ from: move.best.from, to: move.best.to, color: 'emerald' }] : []}
          xray={xray}
          xrayEnabled={xrayEnabled}
        />
      }
      message={
        <div className="flex-1 flex items-center justify-between gap-3">
          {note}
          <div className="flex shrink-0 -mr-2">
            <button type="button" onClick={() => seek(ply - 1)} disabled={ply === 0} aria-label="Previous move" className="icon-button disabled:opacity-30">
              <ArrowLeft className="w-5 h-5" />
            </button>
            <button type="button" onClick={() => seek(ply + 1)} disabled={ply === review.moves.length} aria-label="Next move" className="icon-button disabled:opacity-30">
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      }
      actions={
        canRetry
          ? [
              {
                id: 'retry',
                label: 'Try again',
                icon: RotateCcw,
                active: true,
                onClick: () => beginRetry({ fen: move.fenBefore, color: move.color, best: move.best }),
              },
              ...(isPuzzle
                ? [{ id: 'best', label: 'Show best move', icon: Lightbulb, onClick: () => reveal(ply) }]
                : mistakes.length > 1
                  ? [{ id: 'next', label: 'Next mistake', icon: SkipForward, onClick: () => seek(nextMistake.ply) }]
                  : []),
            ]
          : nextMistake
            ? [
                {
                  id: 'next',
                  label: nextMistake.ply > ply ? 'Next mistake' : 'First mistake',
                  icon: SkipForward,
                  onClick: () => seek(nextMistake.ply),
                },
              ]
            : []
      }
      menu={(close) => (
        <>
          <MenuRow
            icon={ArrowUpDown}
            label={`Review ${side === 'w' ? 'Black' : 'White'} instead`}
            detail={`${review.accuracy[side === 'w' ? 'b' : 'w'] ?? 0}% accuracy`}
            onClick={() => {
              setSide((s) => (s === 'w' ? 'b' : 'w'));
              close();
            }}
          />
          <MenuRow icon={Search} label="Review another game" onClick={chooseAnother} />
          <div className="px-4 py-3 text-sm text-[var(--text-secondary)] leading-relaxed">
            {review.moves.map((m) => (
              <React.Fragment key={m.ply}>
                {m.color === 'w' && <span className="text-[var(--text-muted)]">{m.moveNumber}. </span>}
                <button
                  type="button"
                  onClick={() => {
                    seek(m.ply);
                    close();
                  }}
                  className={`px-1 py-1.5 cursor-pointer hover:underline ${
                    m.label === 'blunder' || m.label === 'mistake'
                      ? 'text-[var(--danger-text)] font-semibold'
                      : 'text-[var(--text-primary)]'
                  }`}
                >
                  {m.san}
                  {m.label === 'blunder' ? '??' : m.label === 'mistake' ? '?' : ''}
                </button>{' '}
              </React.Fragment>
            ))}
          </div>
        </>
      )}
    />
  );
}
