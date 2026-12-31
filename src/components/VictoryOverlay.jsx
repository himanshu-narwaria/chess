import React, { useMemo } from 'react';
import { Star } from 'lucide-react';

const CONFETTI_COLORS = ['#0A84FF', '#30D158', '#FF9F0A', '#FF453A', '#64D2FF'];

function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 22 }, (_, i) => ({
        left: `${8 + ((i * 37) % 84)}%`,
        backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        animationDelay: `${((i % 6) * 0.05).toFixed(2)}s`,
        '--tx': `${(i % 2 === 0 ? 1 : -1) * (14 + ((i * 19) % 44))}px`,
        '--rot': `${(i % 2 === 0 ? 1 : -1) * (240 + ((i * 73) % 360))}deg`,
        '--dur': `${(1.1 + (i % 5) * 0.2).toFixed(2)}s`,
      })),
    []
  );
  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
      {pieces.map((style, i) => (
        <span key={i} className="absolute top-0 w-1.5 h-2 rounded-[2px] animate-confetti" style={style} />
      ))}
    </div>
  );
}

/** Stars, the one lesson worth keeping, and Next. Confetti is saved for bosses. */
export function VictoryOverlay({ mission, stars, earnedXp, nextMission, onNextMission, onOpenMap }) {
  return (
    <div className="result-panel relative" role="status">
      {mission.isBoss && <Confetti />}
      <div className="flex-1 min-w-0">
        <p className="flex items-center gap-1" aria-label={`Solved with ${stars} of 3 stars`}>
          {[1, 2, 3].map((n) => (
            <Star
              key={n}
              aria-hidden="true"
              className={`w-5 h-5 ${
                n <= stars ? 'text-[var(--warning)] fill-[var(--warning)]' : 'text-[var(--border-strong)]'
              }`}
            />
          ))}
          <span className="ml-1.5 text-sm font-mono-num text-[var(--success-text)]">+{earnedXp} XP</span>
        </p>
        <p className="mt-1 text-sm leading-snug text-[var(--text-primary)]">{mission.takeaway}</p>
      </div>
      <div className="result-actions">
        <button
          type="button"
          autoFocus
          onClick={nextMission ? onNextMission : onOpenMap}
          className="primary-button"
        >
          {nextMission ? 'Next mission' : 'All missions'}
        </button>
      </div>
    </div>
  );
}
