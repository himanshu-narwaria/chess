import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  AlertTriangle,
  Eye,
  FileSearch,
  Lightbulb,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import { SAMPLE_AUTOPSY_PGNS, analyzeGameForAutopsy } from '../engine/pgnAutopsy';
import { computeXRayAnalysis } from '../engine/chessAnalytics';
import { ChessBoard } from './ChessBoard';
import { soundEngine } from '../utils/soundEngine';

export function PgnAutopsyModal({
  isOpen,
  onClose,
  boardTheme,
  xrayEnabled,
  onToggleXray,
  onAwardXp,
  onLogBlunder,
}) {
  const [inputText, setInputText] = useState(SAMPLE_AUTOPSY_PGNS[0].pgn);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [errorMsg, setErrorMsg] = useState(null);
  const [result, setResult] = useState(null);
  const [activeBlunderIdx, setActiveBlunderIdx] = useState(0);

  const [fen, setFen] = useState(null);
  const [status, setStatus] = useState('playing'); // 'playing' | 'rewinding' | 'rewritten'
  const [feedback, setFeedback] = useState(null);
  const [showRevealArrow, setShowRevealArrow] = useState(false);
  const [callout, setCallout] = useState(null);
  const [shakeType, setShakeType] = useState(null);
  const abortRef = useRef(null);
  const rewindTimerRef = useRef(null);

  useEffect(() => {
    if (!isOpen) {
      abortRef.current?.abort();
      clearTimeout(rewindTimerRef.current);
      setScanning(false);
      return undefined;
    }
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      abortRef.current?.abort();
      clearTimeout(rewindTimerRef.current);
    };
  }, [isOpen, onClose]);

  const activeBlunder = result?.blunders?.[activeBlunderIdx] || null;

  // Keep all hooks unconditionally before the early null return!
  const xray = useMemo(
    () => (isOpen && xrayEnabled && fen ? computeXRayAnalysis(fen) : null),
    [isOpen, xrayEnabled, fen]
  );

  const arrows = useMemo(() => {
    if (!isOpen || !activeBlunder) return [];
    const list = [];
    if (status === 'playing' && activeBlunder.playedFrom && activeBlunder.playedTo) {
      list.push({
        from: activeBlunder.playedFrom,
        to: activeBlunder.playedTo,
        color: 'red',
      });
    }
    if (showRevealArrow) {
      list.push({
        from: activeBlunder.bestFrom,
        to: activeBlunder.bestTo,
        color: 'emerald',
      });
    }
    return list;
  }, [isOpen, activeBlunder, status, showRevealArrow]);

  if (!isOpen) return null;

  const startRewriteFor = (blunder, idx) => {
    clearTimeout(rewindTimerRef.current);
    setActiveBlunderIdx(idx);
    setFen(blunder.fenBefore);
    setStatus('playing');
    setFeedback(null);
    setShowRevealArrow(false);
    setCallout(null);
  };

  const handleScan = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setScanning(true);
    setErrorMsg(null);
    setProgress({ current: 0, total: 0 });
    try {
      const res = await analyzeGameForAutopsy(
        inputText,
        (current, total) => setProgress({ current, total }),
        { signal: controller.signal }
      );
      if (controller.signal.aborted) return;
      setResult(res);
      if (res.blunders.length > 0) {
        startRewriteFor(res.blunders[0], 0);
      }
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted) return;
      setErrorMsg(err.message || 'Failed to analyze PGN/FEN.');
      setResult(null);
      setFen(null);
    } finally {
      if (!controller.signal.aborted) {
        setScanning(false);
      }
    }
  };

  const handleMoveAttempt = ({ from, to, promotion }) => {
    if (!activeBlunder || status !== 'playing' || !fen) return;

    const chess = new Chess(fen);
    let moveObj;
    try {
      moveObj = chess.move({ from, to, promotion });
    } catch {
      return;
    }
    if (!moveObj) return;

    const playedUci = `${moveObj.from}${moveObj.to}${moveObj.promotion || ''}`;
    const isWin =
      playedUci === activeBlunder.bestUci ||
      moveObj.san.replace(/[+#]/g, '') === activeBlunder.bestSan.replace(/[+#]/g, '');

    if (isWin) {
      setFen(chess.fen());
      setStatus('rewritten');
      soundEngine.playCombo(3);
      soundEngine.playVictory();
      setCallout({ id: Date.now(), text: 'History Rewritten', tone: 'cyan' });
      setFeedback({
        tone: 'good',
        text: `Clean fix! ${activeBlunder.bestSan} flips the evaluation back in your favor.`,
      });
      onAwardXp(80);
      return;
    }

    const prevFen = fen;
    setFen(chess.fen());
    setStatus('rewinding');
    soundEngine.playDefeat();
    setShakeType('heavy');
    setTimeout(() => setShakeType(null), 320);
    setCallout({ id: Date.now(), text: 'Still Vulnerable', tone: 'danger' });
    onLogBlunder(activeBlunder.dnaCategory);
    setFeedback({
      tone: 'danger',
      text: `${moveObj.san} repeats the slip — look for ${activeBlunder.bestSan} or use Reveal Fix.`,
    });

    clearTimeout(rewindTimerRef.current);
    rewindTimerRef.current = setTimeout(() => {
      soundEngine.playRewind();
      setFen(prevFen);
      setStatus('playing');
    }, 1100);
  };

  return (
    <div
      className="fixed inset-0 z-[95] bg-[var(--scrim)] backdrop-blur-[3px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="liquid-glass w-full max-w-5xl rounded-[28px] p-4 sm:p-6 space-y-4 my-auto max-h-[92vh] overflow-y-auto animate-modal-pop"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--border-hairline)]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-[var(--danger-tint)] text-[var(--danger-text)] flex items-center justify-center shrink-0">
              <FileSearch className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-semibold text-base sm:text-lg text-[var(--text-primary)]">
                PGN Autopsy · Rewrite Lost Games
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Paste any PGN or FEN to extract your top 3 evaluation swings into playable drills.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-full matte-inset hover:border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
            aria-label="Close PGN Autopsy"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Input + Rewrite Stage */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-5 space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {SAMPLE_AUTOPSY_PGNS.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => setInputText(sample.pgn)}
                  className="min-h-[44px] px-3 rounded-full matte-card hover:border-[var(--accent)] text-xs font-medium text-[var(--accent-text)] cursor-pointer"
                >
                  {sample.label}
                </button>
              ))}
            </div>

            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              rows={5}
              placeholder="Paste PGN moves or a FEN string..."
              className="w-full rounded-[16px] matte-card focus:border-[var(--accent)] focus:outline-none p-3.5 text-xs font-mono-num text-[var(--text-primary)] resize-y"
            />

            <button
              type="button"
              onClick={handleScan}
              disabled={scanning}
              className="w-full min-h-[44px] px-4 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 text-white font-display font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer spring-transition transition-colors"
            >
              <Swords className="w-4 h-4" />
              <span>
                {scanning
                  ? `Scanning Ply ${progress.current}/${progress.total || '?'}…`
                  : 'Scan Game & Extract Top 3 Blunders'}
              </span>
            </button>

            {errorMsg && (
              <div className="rounded-[16px] bg-[var(--danger-tint)] border border-[var(--danger-border)] p-3 text-xs text-[var(--text-primary)] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-[var(--danger-text)] shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {result && result.blunders.length > 0 && (
              <div className="space-y-2 pt-1">
                <div className="text-xs font-mono-num font-semibold text-[var(--text-secondary)]">
                  Detected Boss Encounters ({result.blunders.length})
                </div>
                {result.blunders.map((b, idx) => {
                  const selected = idx === activeBlunderIdx;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => startRewriteFor(b, idx)}
                      className={`w-full min-h-[44px] p-3.5 rounded-[16px] border text-left spring-transition transition-all cursor-pointer ${
                        selected
                          ? 'bg-[var(--accent-tint)] border-[var(--accent-border)]'
                          : 'matte-card hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display font-semibold text-xs text-[var(--text-primary)]">
                          Boss #{idx + 1} · Move {b.moveNumber} (
                          {b.turnColor === 'w' ? 'White' : 'Black'} {b.playedSan}??)
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-[var(--danger-tint)] text-[var(--danger-text)] font-mono-num text-[11px] font-semibold">
                          -{(b.swingCp / 100).toFixed(1)} swing
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-secondary)] mt-1 leading-snug">
                        {b.hopeExplanation}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Interactive Rewrite History Board */}
          <div className="lg:col-span-7 space-y-3">
            {activeBlunder && fen ? (
              <>
                <div className="matte-card rounded-[20px] p-3.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-mono-num uppercase text-[var(--danger-text)] font-semibold">
                      Red Arrow = Played ({activeBlunder.playedSan}??)
                    </div>
                    <p className="text-sm text-[var(--text-primary)] mt-0.5 leading-snug">
                      {activeBlunder.hopeExplanation}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={onToggleXray}
                      className={`min-h-[44px] px-3 rounded-full border text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
                        xrayEnabled
                          ? 'bg-[var(--accent)] border-transparent text-white'
                          : 'matte-inset text-[var(--text-primary)]'
                      }`}
                    >
                      <Eye className="w-3.5 h-3.5" /> X-Ray
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowRevealArrow(true)}
                      className="min-h-[44px] px-3 rounded-full bg-[var(--warning-tint)] border border-[var(--warning-border)] text-xs font-medium text-[var(--warning-text)] flex items-center gap-1.5 cursor-pointer"
                    >
                      <Lightbulb className="w-3.5 h-3.5" /> Reveal Fix
                    </button>
                    <button
                      type="button"
                      onClick={() => startRewriteFor(activeBlunder, activeBlunderIdx)}
                      className="min-h-[44px] px-3 rounded-full matte-inset text-xs font-medium text-[var(--text-primary)] flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Retry
                    </button>
                  </div>
                </div>

                <div className="w-full max-w-[460px] mx-auto">
                  <ChessBoard
                    fen={fen}
                    orientation={activeBlunder.turnColor}
                    themeId={boardTheme}
                    interactive={status === 'playing'}
                    allowedColor={activeBlunder.turnColor}
                    arrows={arrows}
                    xray={xray}
                    xrayEnabled={xrayEnabled}
                    shakeType={shakeType}
                    callout={callout}
                    onMoveAttempt={handleMoveAttempt}
                  />
                </div>

                {feedback && (
                  <div
                    className={`matte-card rounded-[16px] p-3.5 text-sm flex items-center gap-2.5 ${
                      feedback.tone === 'danger'
                        ? 'border-[var(--danger-border)] bg-[var(--danger-tint)]'
                        : 'border-[var(--success-border)] bg-[var(--success-tint)]'
                    }`}
                  >
                    {feedback.tone === 'danger' ? (
                      <ShieldAlert className="w-4 h-4 text-[var(--danger-text)] shrink-0" />
                    ) : (
                      <Sparkles className="w-4 h-4 text-[var(--success-text)] shrink-0" />
                    )}
                    <span className="text-[var(--text-primary)]">{feedback.text}</span>
                  </div>
                )}
              </>
            ) : (
              <div className="matte-card h-full min-h-[340px] rounded-[24px] flex flex-col items-center justify-center p-6 text-center space-y-2">
                <FileSearch className="w-10 h-10 text-[var(--text-muted)]" />
                <p className="font-display font-semibold text-[var(--text-primary)]">
                  Ready for Game Autopsy
                </p>
                <p className="text-xs text-[var(--text-secondary)] max-w-sm leading-relaxed">
                  Select a sample or paste your own PGN / FEN, then tap{' '}
                  <strong className="text-[var(--accent-text)]">Scan Game</strong> to rewrite your biggest swings.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
