import React, { useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { ChessPiece } from './ChessPiece';
import { BOARD_THEMES } from '../data/sparringData';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function squareCenterPct(sq, orientation) {
  const fileIdx = FILES.indexOf(sq[0]);
  const rankIdx = parseInt(sq[1], 10) - 1; // 0..7
  const col = orientation === 'w' ? fileIdx : 7 - fileIdx;
  const row = orientation === 'w' ? 7 - rankIdx : rankIdx;
  return { x: (col + 0.5) * 12.5, y: (row + 0.5) * 12.5 };
}

const ARROW_COLORS = {
  cyan: '#22d3ee',
  red: '#f43f5e',
  amber: '#f59e0b',
  emerald: '#10b981',
  user: '#38bdf8',
};

const HIGHLIGHT_CYCLE = [
  'rgba(244, 63, 94, 0.45)', // red
  'rgba(34, 211, 238, 0.42)', // cyan
  'rgba(245, 158, 11, 0.45)', // amber
];

export function ChessBoard({
  fen,
  orientation = 'w',
  themeId = 'midnight',
  interactive = true,
  allowedColor = null, // 'w' | 'b' | null (any turn color)
  lastMove = null, // { from, to }
  arrows = [], // [{ from, to, color }]
  pulses = [], // [{ square, color }]
  xray = null, // output of computeXRayAnalysis
  xrayEnabled = false,
  hideLegalDots = false, // Fog-of-War / Sniper Preview mode
  sniperMode = false,
  drawMode = false, // Left-drag draws threat arrow (mobile & desktop friendly)
  lockedArrow = null, // { from, to, color }
  shakeType = null, // 'light' | 'heavy' | null
  callout = null, // { id, text, tone }
  onMoveAttempt, // ({ from, to, promotion }) => boolean|void
  onArrowDrawn, // ({ from, to }) => void
}) {
  const boardRef = useRef(null);
  const [selectedSquare, setSelectedSquare] = useState(null);
  const [pendingPromotion, setPendingPromotion] = useState(null); // { from, to, color }
  const [dragState, setDragState] = useState(null); // { from, piece, startX, startY, x, y, active, hoverSq }
  const [userArrows, setUserArrows] = useState([]); // [{ from, to }]
  const [userSquares, setUserSquares] = useState({}); // { [sq]: colorIndex }
  const [drawingArrow, setDrawingArrow] = useState(null); // { from, to }
  const rightDragFrom = useRef(null);

  const theme = BOARD_THEMES[themeId] || BOARD_THEMES.midnight;

  const { chess, legalMovesByFrom, inCheckSquare } = useMemo(() => {
    const c = new Chess(fen);
    const all = c.moves({ verbose: true });
    const map = {};
    for (const m of all) {
      if (!map[m.from]) map[m.from] = [];
      map[m.from].push(m);
    }
    let checkSq = null;
    if (c.isCheck()) {
      const kSquares = c.findPiece({ type: 'k', color: c.turn() });
      checkSq = kSquares[0] || null;
    }
    return { chess: c, legalMovesByFrom: map, inCheckSquare: checkSq };
  }, [fen]);

  const activeTurn = chess.turn();
  const canPlayColor = interactive && (!allowedColor || allowedColor === activeTurn);

  const squaresGrid = useMemo(() => {
    const rows = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const fileIdx = orientation === 'w' ? c : 7 - c;
        const rankIdx = orientation === 'w' ? 7 - r : r;
        const sq = `${FILES[fileIdx]}${rankIdx + 1}`;
        const isLight = (fileIdx + rankIdx) % 2 === 1;
        const piece = chess.get(sq);
        rows.push({ sq, r, c, fileIdx, rankIdx, isLight, piece });
      }
    }
    return rows;
  }, [chess, orientation]);

  const legalTargets = useMemo(() => {
    if (!selectedSquare || !canPlayColor) return new Map();
    const list = legalMovesByFrom[selectedSquare] || [];
    const m = new Map();
    for (const mv of list) {
      m.set(mv.to, mv);
    }
    return m;
  }, [selectedSquare, legalMovesByFrom, canPlayColor]);

  const dragTargets = useMemo(() => {
    if (!dragState?.active || !canPlayColor) return new Map();
    const list = legalMovesByFrom[dragState.from] || [];
    const m = new Map();
    for (const mv of list) m.set(mv.to, mv);
    return m;
  }, [dragState, legalMovesByFrom, canPlayColor]);

  const activeTargets = dragState?.active ? dragTargets : legalTargets;

  function pointToSquare(clientX, clientY) {
    if (!boardRef.current) return null;
    const rect = boardRef.current.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    if (x < 0 || y < 0 || x >= rect.width || y >= rect.height) return null;
    const col = Math.min(7, Math.max(0, Math.floor((x / rect.width) * 8)));
    const row = Math.min(7, Math.max(0, Math.floor((y / rect.height) * 8)));
    const fileIdx = orientation === 'w' ? col : 7 - col;
    const rankIdx = orientation === 'w' ? 7 - row : row;
    return `${FILES[fileIdx]}${rankIdx + 1}`;
  }

  function tryExecuteMove(from, to) {
    const moves = legalMovesByFrom[from] || [];
    const matching = moves.filter((m) => m.to === to);
    if (!matching.length) return false;

    const needsPromo = matching.some((m) => m.promotion);
    if (needsPromo) {
      const piece = chess.get(from);
      setPendingPromotion({ from, to, color: piece?.color || activeTurn });
      setSelectedSquare(null);
      return true;
    }

    setSelectedSquare(null);
    setUserArrows([]);
    setUserSquares({});
    onMoveAttempt?.({ from, to });
    return true;
  }

  function commitDrawnArrow(fromSq, toSq) {
    if (!fromSq || !toSq || fromSq === toSq) return;
    setUserArrows((prev) => {
      const exists = prev.some((a) => a.from === fromSq && a.to === toSq);
      if (exists && !onArrowDrawn) {
        return prev.filter((a) => !(a.from === fromSq && a.to === toSq));
      }
      const next = exists ? prev : [...prev, { from: fromSq, to: toSq, color: 'user' }];
      return next;
    });
    onArrowDrawn?.({ from: fromSq, to: toSq });
  }

  function handlePointerDown(e, sq, piece) {
    // Right-click OR explicit drawMode left-drag draws threat arrows
    if (e.button === 2 || (e.button === 0 && drawMode)) {
      rightDragFrom.current = sq;
      setDrawingArrow({ from: sq, to: sq });
      e.currentTarget.setPointerCapture?.(e.pointerId);
      return;
    }
    if (e.button !== 0) return;

    // Left click clears right-click tactical annotations (except locked sniper arrow)
    if (userArrows.length || Object.keys(userSquares).length) {
      setUserArrows([]);
      setUserSquares({});
    }

    if (!canPlayColor) {
      setSelectedSquare(null);
      return;
    }

    // If clicking a legal target of already-selected piece, move immediately
    if (selectedSquare && legalTargets.has(sq)) {
      tryExecuteMove(selectedSquare, sq);
      return;
    }

    // Start drag / selection if clicking own movable piece
    if (piece && piece.color === activeTurn) {
      e.currentTarget.setPointerCapture?.(e.pointerId);
      setDragState({
        from: sq,
        piece,
        startX: e.clientX,
        startY: e.clientY,
        x: e.clientX,
        y: e.clientY,
        active: false,
        hoverSq: sq,
      });
    } else {
      setSelectedSquare(null);
    }
  }

  function handlePointerMove(e) {
    if (rightDragFrom.current) {
      const hoverSq = pointToSquare(e.clientX, e.clientY);
      if (hoverSq) {
        setDrawingArrow({ from: rightDragFrom.current, to: hoverSq });
      }
      return;
    }
    if (!dragState) return;
    const dist = Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY);
    const active = dragState.active || dist > 6;
    const hoverSq = pointToSquare(e.clientX, e.clientY);
    setDragState((prev) =>
      prev
        ? {
            ...prev,
            active,
            x: e.clientX,
            y: e.clientY,
            hoverSq,
          }
        : null
    );
  }

  function handlePointerUp(e, sq) {
    if (e.button === 2 || (rightDragFrom.current && drawMode)) {
      const fromSq = rightDragFrom.current;
      rightDragFrom.current = null;
      setDrawingArrow(null);
      const toSq = pointToSquare(e.clientX, e.clientY) || sq;
      if (!fromSq || !toSq) return;
      if (fromSq === toSq) {
        setUserSquares((prev) => {
          const next = { ...prev };
          const cur = next[fromSq];
          if (cur === undefined) next[fromSq] = 0;
          else if (cur + 1 < HIGHLIGHT_CYCLE.length) next[fromSq] = cur + 1;
          else delete next[fromSq];
          return next;
        });
      } else {
        commitDrawnArrow(fromSq, toSq);
      }
      return;
    }

    if (!dragState) return;
    const { from, active } = dragState;
    const dropSq = pointToSquare(e.clientX, e.clientY) || sq;
    setDragState(null);

    if (active) {
      if (dropSq && dropSq !== from) {
        tryExecuteMove(from, dropSq);
      } else {
        setSelectedSquare(from);
      }
    } else {
      // Crisp tap/click toggle
      setSelectedSquare((prev) => (prev === from ? null : from));
    }
  }

  function handlePointerCancel() {
    setDragState(null);
    rightDragFrom.current = null;
    setDrawingArrow(null);
  }

  // Merge X-Ray pins & tension + caller arrows + locked sniper arrow + user arrows
  const allArrows = useMemo(() => {
    const list = [...arrows.map((a) => ({ ...a, kind: 'hint' }))];
    if (lockedArrow) {
      list.push({ ...lockedArrow, color: lockedArrow.color || 'emerald', kind: 'locked' });
    }
    if (xrayEnabled && xray) {
      for (const pin of xray.pinLasers) {
        list.push({
          from: pin.from,
          to: pin.to,
          through: pin.through,
          color: pin.kind === 'absolute' ? 'red' : 'amber',
          kind: 'laser',
        });
      }
      for (const pt of xray.pawnTension) {
        list.push({
          from: pt.from,
          to: pt.to,
          color: 'amber',
          kind: 'tension',
        });
      }
    }
    for (const ua of userArrows) {
      list.push({ ...ua, kind: 'user' });
    }
    if (drawingArrow && drawingArrow.from !== drawingArrow.to) {
      list.push({ from: drawingArrow.from, to: drawingArrow.to, color: 'cyan', kind: 'preview' });
    }
    return list;
  }, [arrows, lockedArrow, xrayEnabled, xray, userArrows, drawingArrow]);

  const pulseMap = useMemo(() => {
    const map = {};
    for (const p of pulses) map[p.square] = p.color;
    return map;
  }, [pulses]);

  const xrayMaps = useMemo(() => {
    const undefended = {};
    const outposts = {};
    const kingDanger = {};
    const weakSquares = {};
    if (xrayEnabled && xray) {
      for (const u of xray.undefended) undefended[u.square] = u;
      for (const o of xray.outposts) outposts[o.square] = o;
      for (const k of xray.kingDanger) kingDanger[k.square] = k;
      for (const w of xray.weakSquares || []) weakSquares[w.square] = w;
    }
    return { undefended, outposts, kingDanger, weakSquares };
  }, [xrayEnabled, xray]);

  const shakeClass =
    shakeType === 'heavy'
      ? 'animate-shake-heavy'
      : shakeType === 'light'
        ? 'animate-shake-light'
        : '';

  return (
    <div className={`relative select-none ${shakeClass}`}>
      <div
        ref={boardRef}
        onContextMenu={(e) => e.preventDefault()}
        onPointerMove={handlePointerMove}
        onPointerCancel={handlePointerCancel}
        onLostPointerCapture={handlePointerCancel}
        className={`relative aspect-square w-full overflow-hidden rounded-xl border-2 ${theme.border} shadow-[0_22px_60px_-15px_rgba(0,0,0,0.85)] touch-none`}
      >
        <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
          {squaresGrid.map(({ sq, r, c, fileIdx, rankIdx, isLight, piece }) => {
            const isSelected = selectedSquare === sq || dragState?.from === sq;
            const isLast = lastMove && (lastMove.from === sq || lastMove.to === sq);
            const targetMove = activeTargets.get(sq);
            const isHoverTarget =
              !hideLegalDots && dragState?.active && dragState.hoverSq === sq && Boolean(targetMove);
            const isKingCheck = inCheckSquare === sq;
            const pulseColor = pulseMap[sq];
            const userColorIdx = userSquares[sq];
            const undef = xrayMaps.undefended[sq];
            const outpost = xrayMaps.outposts[sq];
            const dangerZone = xrayMaps.kingDanger[sq];
            const weakSq = xrayMaps.weakSquares[sq];
            const isDraggedSource = dragState?.active && dragState.from === sq;

            const bg = isLight ? theme.light : theme.dark;
            const showFile = r === 7;
            const showRank = c === 0;
            const coordColor = isLight ? theme.coordLight : theme.coordDark;

            // Fog-of-War peripheral dimming for Mind's Eye Sniper mode
            const isPeripheralFog =
              sniperMode && (fileIdx === 0 || fileIdx === 7 || rankIdx === 0 || rankIdx === 7);

            return (
              <div
                key={sq}
                data-square={sq}
                onPointerDown={(e) => handlePointerDown(e, sq, piece)}
                onPointerUp={(e) => handlePointerUp(e, sq)}
                className="relative flex items-center justify-center transition-colors duration-150"
                style={{ backgroundColor: bg }}
              >
                {isPeripheralFog && (
                  <div className="absolute inset-0 bg-slate-950/32 pointer-events-none" />
                )}

                {/* Weak Square Heatmap Shading (X-Ray Mode) */}
                {weakSq && (
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        weakSq.sideWeakened === 'b'
                          ? `radial-gradient(circle at center, rgba(34,211,238,${weakSq.intensity === 2 ? 0.34 : 0.2}) 0%, rgba(99,102,241,0.12) 65%, transparent 100%)`
                          : `radial-gradient(circle at center, rgba(244,63,94,${weakSq.intensity === 2 ? 0.32 : 0.18}) 0%, rgba(249,115,22,0.1) 65%, transparent 100%)`,
                    }}
                  />
                )}

                {/* Last move highlight */}
                {isLast && (
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{ backgroundColor: theme.lastMove }}
                  />
                )}

                {/* Selected square highlight */}
                {isSelected && (
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{ backgroundColor: theme.selected }}
                  />
                )}

                {/* Right-click user square highlight */}
                {userColorIdx !== undefined && (
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{ backgroundColor: HIGHLIGHT_CYCLE[userColorIdx] }}
                  />
                )}

                {/* Hover ring during drag */}
                {isHoverTarget && (
                  <div className="absolute inset-0.5 rounded-sm border-2 border-cyan-300/90 bg-cyan-400/20 pointer-events-none z-10" />
                )}

                {/* Check glow */}
                {isKingCheck && (
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(circle at center, rgba(244,63,94,0.85) 0%, rgba(244,63,94,0.35) 55%, transparent 80%)',
                    }}
                  />
                )}

                {/* X-Ray Outpost Cyan Tile */}
                {outpost && (
                  <div className="absolute inset-1 rounded-md border border-cyan-400/75 bg-cyan-400/15 pointer-events-none flex items-end justify-end p-0.5">
                    <span className="text-[8px] font-mono-num font-bold text-cyan-300 tracking-tighter">
                      OUT
                    </span>
                  </div>
                )}

                {/* X-Ray King Shelter Danger */}
                {dangerZone && (
                  <div className="absolute inset-0 bg-rose-500/14 border border-rose-500/25 pointer-events-none" />
                )}

                {/* X-Ray Undefended / Hanging Halo */}
                {undef && (
                  <div
                    className={`absolute inset-1 rounded-full pointer-events-none border-2 ${
                      undef.severity === 'critical'
                        ? 'border-rose-500 bg-rose-500/15 shadow-[0_0_16px_rgba(244,63,94,0.92)] animate-pulse'
                        : undef.severity === 'high'
                          ? 'border-amber-400 shadow-[0_0_11px_rgba(245,158,11,0.75)]'
                          : 'border-amber-300/55 border-dashed'
                    }`}
                  />
                )}

                {/* Pulsing Lesson / Hint Target Ring */}
                {pulseColor && (
                  <div
                    className={`absolute inset-1 rounded-lg border-2 pointer-events-none animate-pulse-ring z-10 ${
                      pulseColor === 'red'
                        ? 'border-rose-400 bg-rose-500/15 shadow-[0_0_16px_rgba(244,63,94,0.65)]'
                        : pulseColor === 'amber'
                          ? 'border-amber-400 bg-amber-400/15 shadow-[0_0_16px_rgba(245,158,11,0.6)]'
                          : 'border-cyan-300 bg-cyan-400/15 shadow-[0_0_16px_rgba(34,211,238,0.65)]'
                    }`}
                  />
                )}

                {/* Coordinates */}
                {showRank && (
                  <span
                    className="absolute top-0.5 left-1 text-[10px] font-mono-num font-bold leading-none pointer-events-none opacity-80"
                    style={{ color: coordColor }}
                  >
                    {rankIdx + 1}
                  </span>
                )}
                {showFile && (
                  <span
                    className="absolute bottom-0.5 right-1 text-[10px] font-mono-num font-bold leading-none pointer-events-none opacity-80"
                    style={{ color: coordColor }}
                  >
                    {FILES[fileIdx]}
                  </span>
                )}

                {/* Chess Piece */}
                {piece && !isDraggedSource && (
                  <div
                    className={`relative z-20 w-[86%] h-[86%] transition-transform duration-150 ${
                      drawMode
                        ? 'cursor-crosshair'
                        : canPlayColor && piece.color === activeTurn
                          ? 'cursor-grab active:cursor-grabbing hover:scale-[1.04]'
                          : 'cursor-default'
                    }`}
                  >
                    <ChessPiece type={piece.type} color={piece.color} />
                  </div>
                )}

                {/* Legal Move Indicators (hidden in Mind's Eye / Sniper Fog-of-War mode) */}
                {targetMove && !hideLegalDots && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-30">
                    {targetMove.captured || piece ? (
                      <div className="w-[84%] h-[84%] rounded-full border-[4px] border-cyan-300/75 shadow-[0_0_10px_rgba(34,211,238,0.45)]" />
                    ) : (
                      <div className="w-[28%] h-[28%] rounded-full bg-cyan-300/80 shadow-[0_0_8px_rgba(34,211,238,0.6)]" />
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* SVG Tactical Arrows & X-Ray Laser Overlay */}
        <svg
          viewBox="0 0 100 100"
          className="absolute inset-0 w-full h-full pointer-events-none z-30"
        >
          <defs>
            {Object.entries(ARROW_COLORS).map(([key, hex]) => (
              <marker
                key={key}
                id={`arrow-${key}`}
                markerWidth="4"
                markerHeight="4"
                refX="2.7"
                refY="2"
                orient="auto"
              >
                <path d="M0,0.4 L3.4,2 L0,3.6 Z" fill={hex} />
              </marker>
            ))}
          </defs>

          {allArrows.map((a, idx) => {
            const p1 = squareCenterPct(a.from, orientation);
            const p2 = squareCenterPct(a.to, orientation);
            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const len = Math.hypot(dx, dy) || 1;
            const shorten = a.kind === 'laser' ? 1.5 : 2.5;
            const x2 = p2.x - (dx / len) * shorten;
            const y2 = p2.y - (dy / len) * shorten;
            const colorKey = ARROW_COLORS[a.color] ? a.color : 'cyan';
            const hex = ARROW_COLORS[colorKey];

            if (a.kind === 'laser') {
              const throughPt = a.through ? squareCenterPct(a.through, orientation) : null;
              return (
                <g key={`l-${idx}-${a.from}-${a.to}`}>
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={x2}
                    y2={y2}
                    stroke={hex}
                    strokeWidth="3.2"
                    strokeOpacity="0.24"
                    strokeLinecap="round"
                  />
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={x2}
                    y2={y2}
                    stroke={hex}
                    strokeWidth="1.3"
                    strokeOpacity="0.95"
                    markerEnd={`url(#arrow-${colorKey})`}
                    className="animate-laser-flow"
                  />
                  {throughPt && (
                    <circle
                      cx={throughPt.x}
                      cy={throughPt.y}
                      r="3.2"
                      fill="none"
                      stroke={hex}
                      strokeWidth="0.7"
                      strokeDasharray="1.5 1.2"
                    />
                  )}
                </g>
              );
            }

            if (a.kind === 'tension') {
              return (
                <line
                  key={`t-${idx}-${a.from}-${a.to}`}
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={hex}
                  strokeWidth="0.95"
                  strokeDasharray="1.8 1.4"
                  strokeOpacity="0.88"
                />
              );
            }

            if (a.kind === 'locked') {
              return (
                <g key={`lk-${idx}-${a.from}-${a.to}`}>
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={x2}
                    y2={y2}
                    stroke="#10b981"
                    strokeWidth="4.2"
                    strokeOpacity="0.32"
                    strokeLinecap="round"
                  />
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={x2}
                    y2={y2}
                    stroke="#34d399"
                    strokeWidth="2.1"
                    strokeOpacity="0.95"
                    strokeLinecap="round"
                    markerEnd="url(#arrow-emerald)"
                  />
                </g>
              );
            }

            return (
              <line
                key={`a-${idx}-${a.from}-${a.to}`}
                x1={p1.x}
                y1={p1.y}
                x2={x2}
                y2={y2}
                stroke={hex}
                strokeWidth={a.kind === 'preview' ? '1.8' : '2.1'}
                strokeOpacity={a.kind === 'preview' ? '0.68' : '0.88'}
                strokeDasharray={a.kind === 'preview' ? '2.5 1.8' : undefined}
                strokeLinecap="round"
                markerEnd={`url(#arrow-${colorKey})`}
              />
            );
          })}
        </svg>

        {/* Floating Animated Callout ("FORK!", "PIN!", "BLUNDER PUNISHED!") */}
        {callout && (
          <div
            key={callout.id}
            className="absolute left-1/2 top-1/2 z-40 pointer-events-none animate-callout-pop"
          >
            <div
              className={`px-4 py-1.5 rounded-full font-display font-bold text-base sm:text-lg tracking-wider uppercase border shadow-2xl whitespace-nowrap ${
                callout.tone === 'danger'
                  ? 'bg-rose-950/90 text-rose-200 border-rose-400 shadow-rose-500/40'
                  : callout.tone === 'amber'
                    ? 'bg-amber-950/90 text-amber-200 border-amber-400 shadow-amber-500/40'
                    : 'bg-cyan-950/90 text-cyan-200 border-cyan-300 shadow-cyan-500/50'
              }`}
            >
              {callout.text}
            </div>
          </div>
        )}

        {/* Promotion Picker Overlay */}
        {pendingPromotion && (
          <div className="absolute inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center">
            <div className="glass-panel rounded-2xl p-4 text-center space-y-3 border border-cyan-400/35">
              <div className="text-xs font-mono-num uppercase tracking-widest text-cyan-300">
                Choose Promotion
              </div>
              <div className="flex items-center gap-2.5">
                {['q', 'r', 'b', 'n'].map((promo) => (
                  <button
                    key={promo}
                    type="button"
                    onClick={() => {
                      const { from, to } = pendingPromotion;
                      setPendingPromotion(null);
                      onMoveAttempt?.({ from, to, promotion: promo });
                    }}
                    className="w-14 h-14 rounded-xl bg-slate-800/90 hover:bg-cyan-500/25 border border-slate-600/60 hover:border-cyan-400 p-1.5 transition-all cursor-pointer"
                    aria-label={`Promote to ${promo}`}
                  >
                    <ChessPiece type={promo} color={pendingPromotion.color} />
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setPendingPromotion(null)}
                className="text-xs text-slate-400 hover:text-slate-200 underline cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Floating Dragged Ghost Piece */}
      {dragState?.active && (
        <div
          className="fixed pointer-events-none z-[100] w-14 h-14 sm:w-16 sm:h-16 -translate-x-1/2 -translate-y-1/2 scale-110"
          style={{ left: dragState.x, top: dragState.y }}
        >
          <ChessPiece type={dragState.piece.type} color={dragState.piece.color} />
        </div>
      )}
    </div>
  );
}
