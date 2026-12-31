import React, { useMemo } from 'react';
import { ChevronRight, Flame, ShieldCheck, Star, Swords } from 'lucide-react';

const CONFETTI_COLORS = ['#0A84FF', '#30D158', '#FF9F0A', '#FF453A', '#64D2FF'];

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
    const count = mission.isBoss ? 22 : 14;
    return Array.from({ length: count }, (_, idx) => {
      const leftPct = 8 + ((idx * 37) % 84);
      const tx = ((idx % 2 === 0 ? 1 : -1) * (14 + ((idx * 19) % 44))) + 'px';
      const rot = ((idx % 2 === 0 ? 1 : -1) * (240 + ((idx * 73) % 360))) + 'deg';
      const dur = (1.1 + ((idx % 5) * 0.2)).toFixed(2) + 's';
      const delay = ((idx % 6) * 0.05).toFixed(2) + 's';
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
    <div className="relative overflow-hidden matte-card rounded-[24px] p-5 space-y-3.5 animate-modal-pop border-[var(--success-border)]">
      {/* Subtle celebratory particles */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {particles.map((p) => (
          <span
            key={p.idx}
            className="absolute top-0 w-1.5 h-2 rounded-[2px] animate-confetti"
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
            className={`text-[11px] font-mono-num uppercase tracking-wider font-semibold flex items-center gap-1.5 ${
              mission.isBoss ? 'text-[var(--warning-text)]' : 'text-[var(--success-text)]'
            }`}
          >
            {mission.isBoss && <Swords className="w-3.5 h-3.5 text-[var(--danger-text)]" />}
            <span>
              {mission.isBoss ? 'Boss Defeated' : 'Mission Complete'} · {mission.theme}
            </span>
          </div>

          <div className="flex items-center gap-1 mt-1.5">
            {[1, 2, 3].map((n) => (
              <Star
                key={n}
                className={`w-5 h-5 spring-transition transition-transform ${
                  n <= stars
                    ? 'text-[var(--warning)] fill-[var(--warning)] scale-105'
                    : 'text-[var(--border-strong)]'
                }`}
              />
            ))}
            {earnedXp > 0 && (
              <span className="ml-2 px-2.5 py-0.5 rounded-full bg-[var(--success-tint)] text-[var(--success-text)] text-xs font-mono-num font-semibold">
                +{earnedXp} XP
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-col items-end gap-1">
          <div className="px-2.5 py-1 rounded-full bg-[var(--warning-tint)] text-xs font-mono-num font-semibold text-[var(--warning-text)] flex items-center gap-1">
            <Flame className="w-3.5 h-3.5" />
            <span>Streak {streak}</span>
          </div>
          <span className="text-xs font-mono-num text-[var(--text-secondary)] font-medium">
            Accuracy {accuracyPct}%
          </span>
        </div>
      </div>

      {/* Takeaway */}
      <p className="relative z-10 text-sm text-[var(--text-primary)] leading-relaxed">
        {mission.takeaway}
      </p>

      {/* Mistake Tags */}
      <div className="relative z-10 matte-inset rounded-[12px] px-3 py-2 flex flex-wrap items-center gap-2 text-xs">
        <span className="text-[var(--text-muted)] font-medium">Mistake Tags:</span>
        {uniqueMistakes.length === 0 ? (
          <span className="text-[var(--success-text)] font-medium flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" /> Clean Precision · 0 Slips
          </span>
        ) : (
          uniqueMistakes.map(([tag, count]) => (
            <span
              key={tag}
              className="px-2 py-0.5 rounded-full bg-[var(--danger-tint)] text-[var(--danger-text)] font-mono-num text-[11px] font-medium"
            >
              {tag} ×{count}
            </span>
          ))
        )}
      </div>

      {/* Primary Action */}
      <div className="relative z-10 flex items-center gap-2 pt-0.5">
        {nextMission ? (
          <button
            type="button"
            onClick={onNextMission}
            className="flex-1 min-h-[44px] px-5 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-display font-semibold text-sm flex items-center justify-center gap-1.5 spring-transition transition-colors cursor-pointer"
          >
            <span>Next Mission: {nextMission.title}</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenMap}
            className="flex-1 min-h-[44px] px-5 rounded-full bg-[var(--success)] text-slate-950 font-display font-semibold text-sm cursor-pointer"
          >
            All 30 Missions Complete · Open Map
          </button>
        )}
      </div>
    </div>
  );
}
