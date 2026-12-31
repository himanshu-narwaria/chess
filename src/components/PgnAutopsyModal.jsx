import React, { useMemo, useState } from 'react';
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

  // Interactive "Rewrite History" board state
  const [fen, setFen] = useState(null);
  const [status, setStatus] = useState('playing'); // 'playing' | 'rewinding' | 'rewritten'
  const [feedback, setFeedback] = useState(null);
  const [showRevealArrow, setShowRevealArrow] = useState(false);
  const [callout, setCallout] = useState(null);
  const [shakeType, setShakeType] = useState(null);

  const activeBlunder = result?.blunders?.[activeBlunderIdx] || null;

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
    setActiveBlunderIdx(idx);
    setFen(blunder.fenBefore);
    setStatus('playing');
    setFeedback(null);
    setShowRevealArrow(false);
    setCallout(null);
  };

  const handleScan = async () => {
    setScanning(true);
    setErrorMsg(null);
    setProgress({ current: 0, total: 0 });
    try {
      const res = await analyzeGameForAutopsy(inputText, (current, total) => {
        setProgress({ current, total });
      });
      setResult(res);
      if (res.blunders.length > 0) {
        startRewriteFor(res.blunders[0], 0);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Failed to analyze PGN/FEN.');
      setResult(null);
      setFen(null);
    } finally {
      setScanning(false);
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
      setCallout({ id: Date.now(), text: 'HISTORY REWRITTEN!', tone: 'cyan' });
      setFeedback({
        tone: 'good',
        text: `Clean fix! ${activeBlunder.bestSan} flips the evaluation back in your favor!`,
      });
      onAwardXp(80);
      return;
    }

    // Wrong attempt -> rewind cleanly
    const prevFen = fen;
    setFen(chess.fen());
    setStatus('rewinding');
    soundEngine.playDefeat();
    setShakeType('heavy');
    setTimeout(() => setShakeType(null), 380);
    setCallout({ id: Date.now(), text: 'STILL VULNERABLE', tone: 'danger' });
    onLogBlunder(activeBlunder.dnaCategory);
    setFeedback({
      tone: 'danger',
      text: `${moveObj.san} repeats the slip — look for ${activeBlunder.bestSan} or use Reveal Hint.`,
    });

    setTimeout(() => {
      soundEngine.playRewind();
      setFen(prevFen);
      setStatus('playing');
    }, 1100);
  };

  return (
    <div className="fixed inset-0 z-[95] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="glass-panel w-full max-w-5xl rounded-2xl p-4 sm:p-6 border border-cyan-400/35 space-y-4 my-auto max-h-[94vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-500/18 border border-rose-400/40 flex items-center justify-center">
              <FileSearch className="w-5 h-5 text-rose-300" />
            </div>
            <div>
              <h2 className="font-display font-bold text-lg text-white">
                PGN Autopsy · Turn Lost Games Into Boss Fights
              </h2>
              <p className="text-xs text-slate-400">
                Paste any PGN or crisis FEN to extract your top 3 evaluation swings and rewrite history.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 cursor-pointer"
            aria-label="Close PGN Autopsy"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Input + Sample Presets */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-5 space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-mono-num text-slate-400 mr-1">Samples:</span>
              {SAMPLE_AUTOPSY_PGNS.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => setInputText(sample.pgn)}
                  className="px-2 py-1 rounded-lg bg-slate-900/90 border border-slate-700 hover:border-cyan-400/60 text-[11px] font-semibold text-cyan-200 cursor-pointer"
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
              className="w-full rounded-xl bg-slate-950/85 border border-slate-700/80 focus:border-cyan-400 focus:outline-none p-3 text-xs font-mono-num text-slate-200 resize-y"
            />

            <button
              type="button"
              onClick={handleScan}
              disabled={scanning}
              className="w-full py-2.5 px-4 rounded-xl bg-rose-500 hover:bg-rose-400 disabled:opacity-60 text-white font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Swords className="w-4 h-4" />
              <span>
                {scanning
                  ? `Scanning Ply ${progress.current}/${progress.total || '?'}...`
                  : 'Scan Game & Extract Top 3 Blunders'}
              </span>
            </button>

            {errorMsg && (
              <div className="rounded-xl bg-rose-950/60 border border-rose-500/50 p-3 text-xs text-rose-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Top 3 Blunder Boss Cards */}
            {result && result.blunders.length > 0 && (
              <div className="space-y-2 pt-1">
                <div className="text-[11px] font-mono-num uppercase tracking-wider text-slate-400">
                  Detected Boss Encounters ({result.blunders.length})
                </div>
                {result.blunders.map((b, idx) => {
                  const selected = idx === activeBlunderIdx;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => startRewriteFor(b, idx)}
                      className={`w-full p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        selected
                          ? 'bg-cyan-500/15 border-cyan-400/75'
                          : 'bg-slate-900/75 border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display font-bold text-xs text-white">
                          Boss #{idx + 1} · Move {b.moveNumber} (
                          {b.turnColor === 'w' ? 'White' : 'Black'} played {b.playedSan}??)
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 font-mono-num text-[10px] font-bold">
                          -{(b.swingCp / 100).toFixed(1)} swing
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-1 leading-snug">
                        {b.hopeExplanation}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Interactive Rewrite History Mini-Level */}
          <div className="lg:col-span-7 space-y-3">
            {activeBlunder && fen ? (
              <>
                <div className="rounded-xl bg-slate-900/85 border border-cyan-500/25 p-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-mono-num uppercase tracking-wider text-rose-300 font-bold">
                      Rewrite History · Red Arrow = What Happened ({activeBlunder.playedSan}??)
                    </div>
                    <p className="text-sm font-medium text-slate-100 mt-0.5">
                      {activeBlunder.hopeExplanation}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={onToggleXray}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                        xrayEnabled
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                          : 'bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      <Eye className="w-3.5 h-3.5" /> X-Ray
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowRevealArrow(true)}
                      className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-400/45 text-xs font-semibold text-amber-200 flex items-center gap-1 cursor-pointer"
                    >
                      <Lightbulb className="w-3.5 h-3.5" /> Reveal Fix
                    </button>
                    <button
                      type="button"
                      onClick={() => startRewriteFor(activeBlunder, activeBlunderIdx)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1 cursor-pointer"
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
                    className={`rounded-xl p-3 border text-sm font-medium flex items-center gap-2 ${
                      feedback.tone === 'danger'
                        ? 'bg-rose-950/60 border-rose-500/50 text-rose-100'
                        : 'bg-emerald-950/55 border-emerald-500/45 text-emerald-100'
                    }`}
                  >
                    {feedback.tone === 'danger' ? (
                      <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                    ) : (
                      <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
                    )}
                    <span>{feedback.text}</span>
                  </div>
                )}
              </>
            ) : (
              <div className="h-full min-h-[340px] rounded-2xl border border-dashed border-slate-700/80 bg-slate-900/40 flex flex-col items-center justify-center p-6 text-center space-y-2">
                <FileSearch className="w-10 h-10 text-slate-500" />
                <p className="font-display font-bold text-slate-200">
                  Ready for Game Autopsy
                </p>
                <p className="text-xs text-slate-400 max-w-sm">
                  Click a sample game or paste your own PGN / FEN on the left, then hit{' '}
                  <strong className="text-rose-300">Scan Game</strong> to turn your biggest blunders into playable Boss fights.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
