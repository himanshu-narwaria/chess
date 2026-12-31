import React, { useState } from 'react';
import { ArrowLeft, Ellipsis, Eye, Volume2 } from 'lucide-react';
import { useApp } from '../context';
import { InspectorSheet } from './InspectorSheet';

/** One row in an in-game menu. Pass `checked` to make it an on/off switch. */
export function MenuRow({ icon: Icon, label, detail, checked, danger, onClick, disabled }) {
  const isSwitch = typeof checked === 'boolean';
  return (
    <button
      type="button"
      role={isSwitch ? 'switch' : undefined}
      aria-checked={isSwitch ? checked : undefined}
      onClick={onClick}
      disabled={disabled}
      className={`menu-row ${danger ? 'text-[var(--danger-text)]' : 'text-[var(--text-primary)]'}`}
    >
      {Icon && <Icon className="w-5 h-5 shrink-0 opacity-80" />}
      <span className="flex-1 min-w-0">
        <span className="block text-[15px]">{label}</span>
        {detail && <span className="block text-[13px] text-[var(--text-secondary)]">{detail}</span>}
      </span>
      {isSwitch && <span aria-hidden="true" className="switch" data-on={checked} />}
    </button>
  );
}

export function ScreenHeader({ title, detail, onBack, children }) {
  const { goBack } = useApp();
  return (
    <header className="flex items-center gap-1 h-12 shrink-0">
      <button type="button" onClick={onBack || goBack} aria-label="Back" className="icon-button -ml-2.5">
        <ArrowLeft className="w-5 h-5" />
      </button>
      <h1 className="flex-1 min-w-0 truncate text-[15px] font-semibold text-[var(--text-primary)]">
        {title}
        {detail && <span className="ml-2 font-normal text-[var(--text-secondary)]">{detail}</span>}
      </h1>
      {children}
    </header>
  );
}

/**
 * The one play screen every mode shares: Back, Menu, the board, and at most two
 * actions. Anything else belongs in `menu`.
 *
 * `panel` replaces the message and actions when a round ends. Set `sidePanel`
 * when it is tall: on wide screens it then sits beside the board.
 */
export function PlayShell({ title, detail, top, board, bottom, message, actions = [], panel, sidePanel, menu, onBack }) {
  const { xrayOn, toggleXray, muted, toggleMuted } = useApp();
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);

  return (
    <div className={`play-shell ${bottom ? 'has-strips' : ''} ${sidePanel ? 'has-side-panel' : ''}`}>
      <div className="play-head">
        <ScreenHeader title={title} detail={detail} onBack={onBack}>
          <button type="button" onClick={() => setMenuOpen(true)} aria-label="Menu" className="icon-button -mr-2.5">
            <Ellipsis className="w-5 h-5" />
          </button>
        </ScreenHeader>
      </div>

      <div className="play-top">{top}</div>
      <div className="play-board">{board}</div>
      {bottom && <div className="play-bottom">{bottom}</div>}

      <div className="play-foot">
        {panel || (
          <>
            <div className="play-message" aria-live="polite">
              {message}
            </div>
            {actions.length > 0 && (
              <div className="play-actions">
                {actions.map(({ id, label, icon: Icon, onClick, disabled, active }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={onClick}
                    disabled={disabled}
                    aria-pressed={typeof active === 'boolean' ? active : undefined}
                    className="action-button"
                  >
                    <Icon className="w-[18px] h-[18px] shrink-0" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <InspectorSheet isOpen={menuOpen} onClose={closeMenu} title="Menu">
        <div className="menu-group">
          {typeof menu === 'function' ? menu(closeMenu) : menu}
        </div>
        <div className="menu-group">
          <MenuRow
            icon={Eye}
            label="Show threats"
            detail="Marks loose pieces, pins and weak squares"
            checked={xrayOn}
            onClick={toggleXray}
          />
          <MenuRow icon={Volume2} label="Sound" checked={!muted} onClick={toggleMuted} />
        </div>
      </InspectorSheet>
    </div>
  );
}

/** A line of feedback under the board, with an optional inline action. */
export function Message({ tone = 'neutral', children, action }) {
  const color =
    tone === 'danger'
      ? 'text-[var(--danger-text)]'
      : tone === 'good'
        ? 'text-[var(--success-text)]'
        : 'text-[var(--text-secondary)]';
  return (
    <p className={`text-sm leading-snug ${color}`}>
      {children}
      {action && (
        <button type="button" onClick={action.onClick} className="text-link">
          {action.label}
        </button>
      )}
    </p>
  );
}

/** What to do next once a round ends. The first action is the primary one. */
export function ResultPanel({ title, detail, actions = [] }) {
  return (
    <div className="result-panel" role="status">
      <div className="flex-1 min-w-0">
        <p className="font-display text-lg font-semibold text-[var(--text-primary)]">{title}</p>
        {detail && <p className="text-sm text-[var(--text-secondary)] leading-snug">{detail}</p>}
      </div>
      <div className="result-actions">
        {actions.map((action, idx) => (
          <button
            key={action.label}
            type="button"
            onClick={action.onClick}
            className={idx === 0 ? 'primary-button' : 'action-button'}
          >
            {action.label}
          </button>
        ))}
      </div>
    </div>
  );
}
