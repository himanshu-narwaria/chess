import React, { useEffect } from 'react';
import { X } from 'lucide-react';

/**
 * Floating Liquid Glass slide-over Inspector Sheet.
 * Desktop: glides in cleanly from the right over the backdrop scrim.
 * Mobile: slides up from the bottom with concentric 28px/14px geometry.
 */
export function InspectorSheet({
  isOpen,
  onClose,
  title,
  subtitle,
  badge,
  children,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end md:items-stretch justify-end bg-[var(--scrim)] backdrop-blur-[3px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="liquid-glass w-full md:w-[440px] md:m-3.5 rounded-t-[28px] md:rounded-[28px] p-4 flex flex-col max-h-[86vh] md:max-h-[calc(100vh-28px)] animate-sheet-up md:animate-sheet-right overflow-hidden"
      >
        {/* Mobile grabber indicator */}
        <div className="md:hidden w-9 h-1 rounded-full bg-[var(--border-strong)] mx-auto mb-2.5 shrink-0" />

        {/* Sheet Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--border-hairline)] shrink-0">
          <div className="min-w-0">
            {badge && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono-num font-semibold bg-[var(--accent-tint)] text-[var(--accent-text)] mb-1">
                {badge}
              </span>
            )}
            <h2 className="font-display font-semibold text-base sm:text-lg text-[var(--text-primary)] truncate">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-snug">
                {subtitle}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="min-w-[44px] min-h-[44px] rounded-full matte-inset hover:border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Matte scrollable content interior */}
        <div className="flex-1 overflow-y-auto pt-3.5 pr-0.5 space-y-3">
          {children}
        </div>
      </aside>
    </div>
  );
}
