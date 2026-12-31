import React from 'react';

/**
 * Floating Liquid Glass control pill placed beneath the hero board.
 * Strictly guarantees 44x44px minimum touch targets on every action.
 */
export function FloatingControlPill({ items = [] }) {
  return (
    <div className="liquid-glass inline-flex flex-wrap items-center justify-center gap-1.5 rounded-[26px] sm:rounded-full p-1.5 mx-auto">
      {items.map((item) => {
        const Icon = item.icon;
        const activeClass =
          item.tone === 'danger' && item.active
            ? 'bg-[var(--danger)] text-white shadow-sm'
            : item.tone === 'success' && item.active
              ? 'bg-[var(--success)] text-slate-950 font-semibold shadow-sm'
              : item.active
                ? 'bg-[var(--accent)] text-white shadow-sm'
                : 'text-[var(--text-primary)] hover:bg-[var(--surface-elevated)]';

        return (
          <button
            key={item.id}
            type="button"
            onClick={item.onClick}
            disabled={item.disabled}
            title={item.title}
            aria-label={item.ariaLabel || item.label}
            aria-pressed={typeof item.active === 'boolean' ? item.active : undefined}
            className={`min-h-[44px] min-w-[44px] px-3.5 rounded-full text-xs font-medium flex items-center justify-center gap-1.5 spring-transition transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${activeClass}`}
          >
            {Icon && <Icon className="w-4 h-4 shrink-0" />}
            {item.label && <span className="whitespace-nowrap">{item.label}</span>}
          </button>
        );
      })}
    </div>
  );
}
