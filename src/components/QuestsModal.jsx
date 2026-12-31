import React from 'react';
import { Award, CheckCircle2, Flame, RotateCcw, Trophy, X } from 'lucide-react';
import { RANKS, getRankForXp } from '../data/sparringData';
import { getDefaultState, getQuestCards } from '../utils/storage';
import { soundEngine } from '../utils/soundEngine';

export function QuestsModal({ isOpen, onClose, state, setState, onAwardXp }) {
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
    <div className="fixed inset-0 z-[90] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="glass-panel w-full max-w-lg rounded-2xl p-5 space-y-5 border border-cyan-400/30 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-400" />
            <h2 className="font-display font-bold text-lg text-white">
              Rank Ladder & Daily Quests
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 cursor-pointer"
            aria-label="Close quests modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Rank Summary */}
        <div className="rounded-xl bg-slate-900/85 border border-slate-800 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[11px] font-mono-num text-cyan-300 uppercase">
                {current.badge}
              </span>
              <div className={`text-xl font-display font-bold ${current.color}`}>
                {current.name}
              </div>
            </div>
            <div className="text-right font-mono-num">
              <div className="text-lg font-bold text-white">{state.xp} XP</div>
              <div className="text-xs text-amber-300">★ {totalStars}/90 Stars · Best Streak {state.bestStreak || 0}</div>
            </div>
          </div>

          {next && (
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-slate-400 font-mono-num">
                <span>Next: {next.name}</span>
                <span>{next.minXp - state.xp} XP needed</span>
              </div>
              <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-cyan-400 to-indigo-400"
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

          {/* Rank Ladder Pills */}
          <div className="flex flex-wrap gap-1.5 pt-1">
            {RANKS.map((r) => {
              const reached = state.xp >= r.minXp;
              return (
                <span
                  key={r.name}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-mono-num border ${
                    reached
                      ? 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200'
                      : 'bg-slate-900 border-slate-800 text-slate-500'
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
          <div className="flex items-center gap-1.5 text-xs font-mono-num uppercase tracking-wider text-slate-300 font-bold">
            <Flame className="w-4 h-4 text-amber-400" />
            <span>Daily Micro-Quests</span>
          </div>

          {quests.map((q) => (
            <div
              key={q.id}
              className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 flex items-center justify-between gap-3"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-white">{q.title}</span>
                  <span className="text-[11px] font-mono-num text-amber-300">+{q.rewardXp} XP</span>
                </div>
                <p className="text-xs text-slate-400">{q.description}</p>
                <div className="flex items-center gap-2 pt-0.5">
                  <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 transition-all"
                      style={{ width: `${Math.round((q.current / q.target) * 100)}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-mono-num text-slate-300">
                    {q.current}/{q.target}
                  </span>
                </div>
              </div>

              {q.claimed ? (
                <span className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-xs font-semibold flex items-center gap-1 shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Claimed
                </span>
              ) : q.completed ? (
                <button
                  type="button"
                  onClick={() => handleClaim(q)}
                  className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Award className="w-3.5 h-3.5" /> Claim
                </button>
              ) : (
                <span className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-400 text-xs font-mono-num shrink-0">
                  Active
                </span>
              )}
            </div>
          ))}
        </div>

        <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <span>All progress saved locally in browser</span>
          <button
            type="button"
            onClick={handleResetAll}
            className="text-rose-400 hover:text-rose-300 flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" /> Reset Save
          </button>
        </div>
      </div>
    </div>
  );
}
