import React, { useEffect } from 'react';
import { Award, CheckCircle2, Flame, RotateCcw, Trophy, X } from 'lucide-react';
import { RANKS, getRankForXp } from '../data/sparringData';
import { getDefaultState, getQuestCards } from '../utils/storage';
import { soundEngine } from '../utils/soundEngine';

export function QuestsModal({ isOpen, onClose, state, setState, onAwardXp }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const { current, next } = getRankForXp(state.xp);
  const quests = getQuestCards(state.quests);
  const totalStars = Object.values(state.starsByMission).reduce((a, b) => a + b, 0);

  const handleClaim = (quest) => {
    if (!quest.completed || quest.claimed) return;
    soundEngine.playVictory();
    setState((prev) => ({
      ...prev,
      quests: {
        ...prev.quests,
        claimed: [...(prev.quests.claimed || []), quest.id],
      },
    }));
    onAwardXp(quest.rewardXp);
  };

  const handleResetAll = () => {
    const fresh = getDefaultState();
    setState(fresh);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[90] bg-[var(--scrim)] backdrop-blur-[3px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="liquid-glass w-full max-w-lg rounded-[28px] p-5 space-y-5 max-h-[90vh] overflow-y-auto animate-modal-pop"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[var(--warning-tint)] text-[var(--warning-text)] flex items-center justify-center">
              <Trophy className="w-4 h-4" />
            </div>
            <h2 className="font-display font-semibold text-lg text-[var(--text-primary)]">
              Rank Ladder & Daily Quests
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-full matte-inset hover:border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
            aria-label="Close quests modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Matte Rank Summary */}
        <div className="matte-card rounded-[18px] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-mono-num text-[var(--accent-text)] font-semibold uppercase">
                {current.badge}
              </span>
              <div className={`text-xl font-display font-semibold ${current.color}`}>
                {current.name}
              </div>
            </div>
            <div className="text-right font-mono-num">
              <div className="text-lg font-semibold text-[var(--text-primary)]">{state.xp} XP</div>
              <div className="text-xs text-[var(--warning-text)]">
                ★ {totalStars}/90 · Best Streak {state.bestStreak || 0}
              </div>
            </div>
          </div>

          {next && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs text-[var(--text-secondary)] font-mono-num">
                <span>Next: {next.name}</span>
                <span>{next.minXp - state.xp} XP needed</span>
              </div>
              <div className="h-1.5 rounded-full bg-[var(--surface-elevated)] overflow-hidden">
                <div
                  className="h-full bg-[var(--accent)] spring-transition transition-all"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round(((state.xp - current.minXp) / (next.minXp - current.minXp)) * 100)
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-1.5 pt-1">
            {RANKS.map((r) => {
              const reached = state.xp >= r.minXp;
              return (
                <span
                  key={r.name}
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono-num font-medium ${
                    reached
                      ? 'bg-[var(--accent-tint)] text-[var(--accent-text)]'
                      : 'matte-inset text-[var(--text-muted)]'
                  }`}
                >
                  {r.name}
                </span>
              );
            })}
          </div>
        </div>

        {/* Daily Micro-Quests */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-mono-num uppercase tracking-wider text-[var(--text-secondary)] font-semibold">
            <Flame className="w-4 h-4 text-[var(--warning-text)]" />
            <span>Daily Micro-Quests</span>
          </div>

          {quests.map((q) => (
            <div
              key={q.id}
              className="matte-card rounded-[16px] p-3.5 flex items-center justify-between gap-3"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-[var(--text-primary)]">{q.title}</span>
                  <span className="text-xs font-mono-num text-[var(--warning-text)] font-semibold">
                    +{q.rewardXp} XP
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">{q.description}</p>
                <div className="flex items-center gap-2 pt-0.5">
                  <div className="flex-1 h-1.5 rounded-full bg-[var(--surface-elevated)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--success)] spring-transition transition-all"
                      style={{ width: `${Math.round((q.current / q.target) * 100)}%` }}
                    />
                  </div>
                  <span className="text-xs font-mono-num text-[var(--text-secondary)]">
                    {q.current}/{q.target}
                  </span>
                </div>
              </div>

              {q.claimed ? (
                <span className="min-h-[44px] px-3 rounded-full bg-[var(--success-tint)] text-[var(--success-text)] text-xs font-medium flex items-center gap-1 shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Claimed
                </span>
              ) : q.completed ? (
                <button
                  type="button"
                  onClick={() => handleClaim(q)}
                  className="min-h-[44px] px-4 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold text-xs flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Award className="w-3.5 h-3.5" /> Claim
                </button>
              ) : (
                <span className="min-h-[44px] px-3 rounded-full matte-inset text-[var(--text-muted)] text-xs font-mono-num flex items-center shrink-0">
                  Active
                </span>
              )}
            </div>
          ))}
        </div>

        <div className="pt-2 border-t border-[var(--border-hairline)] flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span>Progress stored locally</span>
          <button
            type="button"
            onClick={handleResetAll}
            className="min-h-[44px] px-3 rounded-full text-[var(--danger-text)] hover:bg-[var(--danger-tint)] flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Save
          </button>
        </div>
      </div>
    </div>
  );
}
