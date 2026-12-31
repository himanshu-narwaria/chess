import React from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { ScreenHeader } from './PlayShell';

/** A step before the board appears: pick something, or press start. */
export function SetupScreen({ title, heading, detail, children, action }) {
  return (
    <div className="setup-screen">
      <ScreenHeader title={title} />
      <div className="pt-4 pb-6">
        <h2 className="font-display text-[26px] leading-tight font-semibold text-[var(--text-primary)]">
          {heading}
        </h2>
        {detail && <p className="mt-2 text-[15px] text-[var(--text-secondary)]">{detail}</p>}
      </div>
      {children}
      {action && (
        <div className="setup-action">
          <button type="button" onClick={action.onClick} disabled={action.disabled} className="primary-button w-full">
            {action.label}
          </button>
        </div>
      )}
    </div>
  );
}

/** Rows that open something straight away. */
export function PickList({ items, onPick }) {
  return (
    <div className="menu-group">
      {items.map((item) => (
        <button key={item.id} type="button" onClick={() => onPick(item.id)} className="menu-row">
          <span className="flex-1 min-w-0">
            <span className="block text-[15px] font-medium text-[var(--text-primary)]">{item.title}</span>
            <span className="block text-[13px] text-[var(--text-secondary)]">{item.detail}</span>
          </span>
          {item.done ? (
            <span className="flex items-center gap-1 text-[13px] text-[var(--success-text)]">
              <Check className="w-4 h-4" aria-hidden="true" />
              {item.done}
            </span>
          ) : (
            <ChevronRight className="w-4 h-4 text-[var(--text-muted)]" aria-hidden="true" />
          )}
        </button>
      ))}
    </div>
  );
}
