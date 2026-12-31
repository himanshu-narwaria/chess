import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

const FOCUSABLE = 'button:not([disabled]), textarea, a[href], input:not(.hidden)';

/**
 * Sheet for everything that isn't needed on screen while playing.
 * Slides from the right on desktop and from the bottom on phones.
 */
export function InspectorSheet({ isOpen, onClose, title, subtitle, children }) {
  const panelRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return undefined;
    const opener = document.activeElement;
    panelRef.current?.focus({ preventScroll: true });

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        onCloseRef.current?.();
        return;
      }
      if (e.key !== 'Tab' || !panelRef.current) return;
      const items = [...panelRef.current.querySelectorAll(FOCUSABLE)];
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === panelRef.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (opener?.isConnected) opener.focus?.({ preventScroll: true });
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end md:items-start justify-end bg-[var(--scrim)]"
      onClick={onClose}
    >
      <aside
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="sheet w-full md:w-[400px] md:m-3 rounded-t-[24px] md:rounded-[24px] p-4 flex flex-col max-h-[86dvh] md:max-h-[calc(100dvh-24px)] animate-sheet-up md:animate-sheet-right overflow-hidden outline-none"
      >
        <div className="flex items-start justify-between gap-3 pb-3 shrink-0">
          <div className="min-w-0 pt-2 pl-1">
            <h2 className="font-display font-semibold text-lg text-[var(--text-primary)]">{title}</h2>
            {subtitle && <p className="text-sm text-[var(--text-secondary)] mt-0.5">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label={`Close ${title}`} className="icon-button">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto space-y-3">{children}</div>
      </aside>
    </div>
  );
}
