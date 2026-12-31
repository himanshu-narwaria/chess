import React from 'react';
import { Check } from 'lucide-react';
import { getQuestCards } from '../utils/storage';
import { soundEngine } from '../utils/soundEngine';
import { InspectorSheet } from './InspectorSheet';

export function QuestsModal({ isOpen, onClose, state, setState, onAwardXp }) {
  const claim = (quest) => {
    soundEngine.playVictory();
    setState((prev) => ({
      ...prev,
      quests: { ...prev.quests, claimed: [...prev.quests.claimed, quest.id] },
    }));
    onAwardXp(quest.rewardXp);
  };

  return (
    <InspectorSheet isOpen={isOpen} onClose={onClose} title="Daily goals" subtitle="New goals every day.">
      <ul className="menu-group">
        {getQuestCards(state.quests).map((q) => (
          <li key={q.id} className="menu-row cursor-default">
            <span className="flex-1 min-w-0">
              <span className="block text-[15px] text-[var(--text-primary)]">{q.description}</span>
              <span className="block mt-0.5 text-[13px] font-mono-num text-[var(--text-secondary)]">
                {q.current} of {q.target}, worth {q.rewardXp} XP
              </span>
            </span>
            {q.claimed ? (
              <span className="flex items-center gap-1 text-[13px] text-[var(--success-text)]">
                <Check className="w-4 h-4" aria-hidden="true" /> Claimed
              </span>
            ) : (
              q.completed && (
                <button type="button" onClick={() => claim(q)} className="primary-button min-h-[44px]">
                  Claim
                </button>
              )
            )}
          </li>
        ))}
      </ul>
    </InspectorSheet>
  );
}
