import React, { useMemo } from 'react';
import { ChevronRight, Flame, ShieldCheck, Star, Swords } from 'lucide-react';

const CONFETTI_COLORS = ['#22d3ee', '#34d399', '#fbbf24', '#f43f5e', '#818cf8'];

export function VictoryOverlay({
  mission,
  stars,
  accuracyPct,
  mistakeTags = [],
  streak,
  earnedXp,
  nextMission,
  onNextMission,
  onOpenMap,
}) {
  const particles = useMemo(() => {
    const count = mission.isBoss ? 28 : 18;
    return Array.from({ length: count }, (_, idx) => {
      const leftPct = 6 + ((idx * 37) % 88);
      const tx = ((idx % 2 === 0 ? 1 : -1) * (16 + ((idx * 19) % 52))) + 'px';
      const rot = ((idx % 2 === 0 ? 1 : -1) * (280 + ((idx * 73) % 420))) + 'deg';
      const dur = (1.15 + ((idx % 5) * 0.22)).toFixed(2) + 's';
      const delay = ((idx % 6) * 0.06).toFixed(2) + 's';
      const color = CONFETTI_COLORS[idx % CONFETTI_COLORS.length];
      return { idx, leftPct, tx, rot, dur, delay, color };
    });
  }, [mission.id, mission.isBoss]);

  const uniqueMistakes = useMemo(() => {
    const counts = {};
    for (const tag of mistakeTags) {
      counts[tag] = (counts[tag] || 0) + 1;
    }
    return Object.entries(counts);
  }, [mistakeTags]);

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border p-4 space-y-3.5 ${
        mission.isBoss
          ? 'bg-gradient-to-br from-rose-950/85 via-slate-900/95 to-amber-950/75 border-amber-400/60 shadow-[0_0_32px_rgba(245,158,11,0.2)]'
          : 'bg-gradient-to-br from-emerald-950/80 via-slate-900/90 to-cyan-950/70 border-emerald-400/45'
      }`}
    >
      {/* Pure CSS Confetti Burst */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {particles.map((p) => (
          <span
            key={p.idx}
            className="absolute top-0 w-2 h-2.5 rounded-[2px] animate-confetti"
            style={{
              left: `${p.leftPct}%`,
              backgroundColor: p.color,
              animationDelay: p.delay,
              '--tx': p.tx,
              '--rot': p.rot,
              '--dur': p.dur,
            }}
          />
        ))}
      </div>

      {/* Header Row */}
      <div className="relative z-10 flex items-start justify-between gap-3">
        <div>
          <div
            className={`text-[11px] font-mono-num uppercase tracking-wider font-bold flex items-center gap-1.5 ${
              mission.isBoss ? 'text-amber-300' : 'text-emerald-300'
            }`}
          >
            {mission.isBoss && <Swords className="w-3.5 h-3.5 text-rose-400" />}
            <span>
              {mission.isBoss ? 'BOSS DEFEATED' : 'VICTORY'} · {mission.theme}
            </span>
          </div>

          <div className="flex items-center gap-1 mt-1.5">
            {[1, 2, 3].map((n) => (
              <Star
                key={n}
                className={`w-5 h-5 transition-transform ${
                  n <= stars ? 'text-amber-400 fill-amber-400 scale-105' : 'text-slate-700'
                }`}
              />
            ))}
            {earnedXp > 0 && (
              <span className="ml-2 px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-[11px] font-mono-num font-bold text-emerald-200">
                +{earnedXp} XP
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-col items-end gap-1">
          <div className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/35 text-xs font-mono-num font-bold text-amber-300 flex items-center gap-1">
            <Flame className="w-3.5 h-3.5" />
            <span>Streak {streak}</span>
          </div>
          <span className="text-[11px] font-mono-num text-cyan-200 font-bold">
            Accuracy: {accuracyPct}%
          </span>
        </div>
      </div>

      {/* Takeaway */}
      <p className="relative z-10 text-sm text-slate-100 leading-snug">{mission.takeaway}</p>

      {/* Mistake Tag Breakdown */}
      <div className="relative z-10 rounded-xl bg-slate-950/60 border border-slate-800/80 px-3 py-2 flex flex-wrap items-center gap-2 text-[11px]">
        <span className="font-mono-num uppercase text-slate-400">Mistake Tags:</span>
        {uniqueMistakes.length === 0 ? (
          <span className="text-emerald-300 font-semibold flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" /> Flawless Precision · 0 Slips
          </span>
        ) : (
          uniqueMistakes.map(([tag, count]) => (
            <span
              key={tag}
              className="px-2 py-0.5 rounded-md bg-rose-500/18 border border-rose-400/35 text-rose-200 font-mono-num"
            >
              {tag} ×{count}
            </span>
          ))
        )}
      </div>

      {/* One-Click Next Mission CTA */}
      <div className="relative z-10 flex items-center gap-2 pt-0.5">
        {nextMission ? (
          <button
            type="button"
            onClick={onNextMission}
            className="flex-1 py-2.5 px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-[0_0_20px_rgba(34,211,238,0.3)]"
          >
            <span>Next Mission: {nextMission.title}</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenMap}
            className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-sm cursor-pointer"
          >
            All 30 Missions Complete! Open Map
          </button>
        )}
      </div>
    </div>
  );
}
