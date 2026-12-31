import { Chess } from 'chess.js';
import { fallbackAnalyze } from './fallbackEngine.js';

/**
 * Stockfish 19 Lite Single Web Worker Bridge with seamless JS minimax fallback.
 * Uses single-threaded WASM (~1.8 MB) requiring zero Cross-Origin-Isolation headers.
 */
class StockfishBridge {
  constructor() {
    this.worker = null;
    this.ready = false;
    this.initializing = false;
    this.failed = false;
    this.mode = 'initializing'; // 'stockfish-19' | 'js-fallback' | 'initializing'
    this._queue = Promise.resolve();
    this._listeners = new Set();
    this._needsDrain = false;
  }

  onStatusChange(cb) {
    this._listeners.add(cb);
    cb({ mode: this.mode, ready: this.ready });
    return () => this._listeners.delete(cb);
  }

  _notify() {
    for (const cb of this._listeners) {
      try {
        cb({ mode: this.mode, ready: this.ready });
      } catch {
        // ignore listener errors
      }
    }
  }

  async init() {
    if (this.ready || this.failed) return this.ready;
    if (this.initializing) {
      return new Promise((resolve) => {
        const unsub = this.onStatusChange(({ mode }) => {
          if (mode !== 'initializing') {
            unsub();
            resolve(mode === 'stockfish-19');
          }
        });
      });
    }

    this.initializing = true;

    // file:// protocol cannot reliably spawn module/WASM workers in Chromium
    if (typeof window === 'undefined' || window.location.protocol === 'file:' || typeof Worker === 'undefined') {
      this._fallback('Offline file protocol');
      return false;
    }

    try {
      const baseHref = window.location.href;
      const wasmUrl = new URL('engine/stockfish-19-lite-single.wasm', baseHref).href;
      const scriptUrl = new URL('engine/stockfish-19-lite-single.js', baseHref).href;
      const workerUrl = `${scriptUrl}#${encodeURIComponent(wasmUrl)}`;

      const worker = new Worker(workerUrl);
      this.worker = worker;

      const booted = await new Promise((resolve) => {
        const timer = setTimeout(() => {
          cleanup();
          resolve(false);
        }, 7500);
        const onMsg = (ev) => {
          const line = typeof ev.data === 'string' ? ev.data : '';
          if (line.includes('uciok')) {
            worker.postMessage('isready');
          } else if (line.includes('readyok')) {
            cleanup();
            resolve(true);
          }
        };
        const onBootError = () => {
          cleanup();
          resolve(false);
        };
        const cleanup = () => {
          clearTimeout(timer);
          worker.removeEventListener('message', onMsg);
          worker.removeEventListener('error', onBootError);
        };
        worker.addEventListener('message', onMsg);
        worker.addEventListener('error', onBootError);
        worker.postMessage('uci');
      });

      if (!booted) {
        try {
          worker.terminate();
        } catch {}
        this._fallback('WASM worker handshake timed out');
        return false;
      }

      // Guard post-boot worker crashes so future queries fail over cleanly
      worker.addEventListener('error', () => {
        try {
          worker.terminate();
        } catch {}
        this.worker = null;
        this._fallback('Worker runtime error');
      });

      this.ready = true;
      this.initializing = false;
      this.mode = 'stockfish-19';
      this._notify();
      return true;
    } catch {
      this._fallback('Worker initialization error');
      return false;
    }
  }

  _fallback() {
    this.failed = true;
    this.ready = false;
    this.initializing = false;
    this.mode = 'js-fallback';
    this._notify();
  }

  /**
   * Serializes engine queries and guarantees stale timed-out UCI output
   * is drained via isready/readyok before the next query attaches listeners.
   */
  analyze(fen, options = {}) {
    this._queue = this._queue.then(() => this._runAnalyze(fen, options)).catch(() => fallbackAnalyze(fen, options));
    return this._queue;
  }

  async _drainStopBarrier() {
    if (!this._needsDrain || !this.worker) return;
    this._needsDrain = false;
    await new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.worker?.removeEventListener('message', onReady);
        resolve();
      }, 600);
      const onReady = (ev) => {
        const line = typeof ev.data === 'string' ? ev.data : '';
        if (line === 'readyok' || line.includes('readyok')) {
          clearTimeout(timer);
          this.worker?.removeEventListener('message', onReady);
          resolve();
        }
      };
      this.worker.addEventListener('message', onReady);
      try {
        this.worker.postMessage('isready');
      } catch {
        clearTimeout(timer);
        resolve();
      }
    });
  }

  _pickPersonalityCandidate(candidates, sideToMove, personality, legalMoves) {
    if (!personality || personality === 'gm' || candidates.length < 2) {
      return candidates[0]?.uci || null;
    }

    const sign = sideToMove === 'w' ? 1 : -1;
    const topScore = candidates[0].cp ?? 0;
    const bandCp = personality === 'reckless' || personality === 'trickster' ? 95 : 70;

    let bestCandidate = candidates[0];
    let bestPref = -Infinity;

    for (const c of candidates) {
      if (Math.abs((c.cp ?? 0) - topScore) > bandCp) continue;
      if (c.mate && Math.abs(c.mate) <= 3 && c !== candidates[0]) continue;

      const mv = legalMoves.find((m) => `${m.from}${m.to}${m.promotion || ''}` === c.uci);
      if (!mv) continue;

      let pref = (c.cp ?? 0) * sign;
      if (personality === 'reckless') {
        if (mv.piece === 'p' && ['f', 'g', 'h'].includes(mv.from[0])) pref += 55;
        if (mv.san.includes('+')) pref += 45;
      } else if (personality === 'wall') {
        if (mv.piece === 'p' && ['a', 'c', 'e', 'h'].includes(mv.from[0])) pref += 35;
        if (!mv.captured && !mv.san.includes('+')) pref += 20;
      } else if (personality === 'trickster') {
        if (mv.piece === 'q' || mv.piece === 'n') pref += 35;
        if (mv.san.includes('+')) pref += 40;
      } else if (personality === 'grinder') {
        if (mv.captured === 'q') pref += 110;
        if (mv.piece === 'r') pref += 25;
      }

      if (pref > bestPref) {
        bestPref = pref;
        bestCandidate = c;
      }
    }

    return bestCandidate?.uci || candidates[0]?.uci || null;
  }

  async _runAnalyze(fen, { depth = 10, movetime = 450, skillLevel = 20, multiPv = 3, personality = null } = {}) {
    const ok = await this.init();
    if (!ok || !this.worker) {
      return fallbackAnalyze(fen, { depth: Math.min(3, Math.max(1, Math.round(depth / 4))), multiPv, personality });
    }

    await this._drainStopBarrier();
    if (!this.worker) {
      return fallbackAnalyze(fen, { depth: Math.min(3, Math.max(1, Math.round(depth / 4))), multiPv, personality });
    }

    const chess = new Chess(fen);
    const sideToMove = chess.turn();
    const legalMoves = chess.moves({ verbose: true });
    if (!legalMoves.length) {
      return fallbackAnalyze(fen, { depth: 1, multiPv });
    }

    return new Promise((resolve) => {
      const pvMap = new Map();
      let bestMove = null;
      let done = false;

      const finish = (timedOut = false) => {
        if (done) return;
        done = true;
        this.worker?.removeEventListener('message', onMsg);
        if (timedOut) {
          this._needsDrain = true;
          try {
            this.worker?.postMessage('stop');
          } catch {}
        }

        const candidates = Array.from(pvMap.entries())
          .sort((a, b) => a[0] - b[0])
          .map(([, info]) => info)
          .filter((c) => c.uci);

        if (personality && candidates.length > 1) {
          bestMove = this._pickPersonalityCandidate(candidates, sideToMove, personality, legalMoves) || bestMove;
        } else if (!bestMove && candidates.length) {
          bestMove = candidates[0].uci;
        }

        if (!bestMove) {
          resolve(fallbackAnalyze(fen, { depth: 2, multiPv, personality }));
          return;
        }

        const top = candidates[0] || { cp: 0, mate: null };
        resolve({
          bestMove,
          evalCp: top.cp ?? 0,
          mateIn: top.mate ?? null,
          candidates,
          engine: 'stockfish-19',
        });
      };

      const timeoutMs = Math.max(1400, movetime + 1200);
      const timer = setTimeout(() => finish(true), timeoutMs);

      const onMsg = (ev) => {
        const line = typeof ev.data === 'string' ? ev.data : '';
        if (line.startsWith('info ') && line.includes(' pv ')) {
          const multipvMatch = line.match(/\bmultipv (\d+)/);
          const pvIdx = multipvMatch ? parseInt(multipvMatch[1], 10) : 1;
          const cpMatch = line.match(/\bscore cp (-?\d+)/);
          const mateMatch = line.match(/\bscore mate (-?\d+)/);
          const pvMatch = line.match(/\bpv (.+)$/);

          const sign = sideToMove === 'w' ? 1 : -1;
          let cp = cpMatch ? parseInt(cpMatch[1], 10) * sign : null;
          const mate = mateMatch ? parseInt(mateMatch[1], 10) * sign : null;
          if (mate !== null) {
            cp = mate > 0 ? 95000 - Math.abs(mate) * 100 : -95000 + Math.abs(mate) * 100;
          }
          const pvMoves = pvMatch ? pvMatch[1].trim().split(/\s+/) : [];
          const uci = pvMoves[0] || null;
          let san = uci;
          if (uci) {
            const match = legalMoves.find(
              (m) => `${m.from}${m.to}${m.promotion || ''}` === uci
            );
            if (match) san = match.san;
          }
          pvMap.set(pvIdx, {
            uci,
            san,
            from: uci ? uci.slice(0, 2) : null,
            to: uci ? uci.slice(2, 4) : null,
            promotion: uci && uci.length > 4 ? uci[4] : undefined,
            cp: cp ?? 0,
            score: cp ?? 0,
            mate,
            pv: pvMoves.slice(0, 4),
          });
        } else if (line.startsWith('bestmove ')) {
          clearTimeout(timer);
          const parts = line.split(/\s+/);
          bestMove = parts[1] && parts[1] !== '(none)' ? parts[1] : null;
          finish(false);
        }
      };

      this.worker.addEventListener('message', onMsg);
      this.worker.postMessage(`setoption name MultiPV value ${Math.max(1, Math.min(4, multiPv))}`);
      this.worker.postMessage(`setoption name Skill Level value ${Math.max(0, Math.min(20, skillLevel))}`);
      this.worker.postMessage(`position fen ${fen}`);
      if (movetime) {
        this.worker.postMessage(`go depth ${depth} movetime ${movetime}`);
      } else {
        this.worker.postMessage(`go depth ${depth}`);
      }
    });
  }
}

export const stockfishBridge = new StockfishBridge();
