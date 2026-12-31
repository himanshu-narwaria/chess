import React, { useState } from 'react';
import { Check } from 'lucide-react';
import { SPARRING_BOTS } from '../data/sparringData';
import { SetupScreen } from './SetupScreen';

const SIDES = [
  { id: 'w', label: 'White' },
  { id: 'random', label: 'Random' },
  { id: 'b', label: 'Black' },
];

export function NewGameView({ state, onStart }) {
  const beaten = state.sparringStats.beaten;
  // Suggest the next rival to beat, so most players only need to press Start
  const suggested = SPARRING_BOTS.find((b) => !beaten.includes(b.id)) || SPARRING_BOTS[SPARRING_BOTS.length - 1];
  const [botId, setBotId] = useState(suggested.id);
  const [side, setSide] = useState('w');
  const bot = SPARRING_BOTS.find((b) => b.id === botId);
  const replacing = Boolean(state.game && !state.game.result && state.game.moves.length > 0);

  const start = () => onStart(botId, side === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : side);

  return (
    <SetupScreen
      title="New game"
      heading="Choose your rival"
      detail={replacing ? 'Starting a new game replaces the one you have in progress.' : null}
      action={{ label: `Play ${bot.name}`, onClick: start }}
    >
      <div role="radiogroup" aria-label="Rival" className="menu-group">
        {SPARRING_BOTS.map((b) => (
          <button
            key={b.id}
            type="button"
            role="radio"
            aria-checked={b.id === botId}
            onClick={() => setBotId(b.id)}
            className="menu-row"
          >
            <span className="flex-1 min-w-0">
              <span className="text-[16px] font-medium text-[var(--text-primary)]">{b.name}</span>
              <span className="block text-[13px] text-[var(--text-secondary)]">{b.tagline}</span>
            </span>
            {beaten.includes(b.id) && (
              <span className="flex items-center gap-1 text-[13px] text-[var(--success-text)]">
                <Check className="w-4 h-4" aria-hidden="true" /> Beaten
              </span>
            )}
            <span className="font-mono-num text-[15px] text-[var(--text-primary)]">{b.elo}</span>
          </button>
        ))}
      </div>

      <div role="radiogroup" aria-label="Your pieces" className="segmented mt-4">
        {SIDES.map((s) => (
          <button key={s.id} type="button" role="radio" aria-checked={s.id === side} onClick={() => setSide(s.id)}>
            {s.label}
          </button>
        ))}
      </div>
    </SetupScreen>
  );
}
