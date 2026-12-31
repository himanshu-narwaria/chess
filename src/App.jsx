import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BookOpen,
  Bot,
  Compass,
  FileSearch,
  Flame,
  Palette,
  Radio,
  Shield,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { BOARD_THEMES, getRankForXp } from './data/sparringData';
import { getQuestCards, loadState, saveState } from './utils/storage';
import { soundEngine } from './utils/soundEngine';
import { broadcastEngine } from './utils/broadcastEngine';
import { CampaignView } from './components/CampaignView';
import { OpeningSurvivalView } from './components/OpeningSurvivalView';
import { MasterPlanView } from './components/MasterPlanView';
import { SparringView } from './components/SparringView';
import { DnaLabView } from './components/DnaLabView';
import { BlitzGauntletView } from './components/BlitzGauntletView';
import { QuestsModal } from './components/QuestsModal';
import { PgnAutopsyModal } from './components/PgnAutopsyModal';

export default function App() {
  const [state, setState] = useState(() => loadState());
  const [mode, setMode] = useState('campaign'); // 'campaign' | 'openings' | 'master' | 'sparring' | 'dna' | 'blitz'
  const [questsOpen, setQuestsOpen] = useState(false);
  const [autopsyOpen, setAutopsyOpen] = useState(false);
  const [xpPop, setXpPop] = useState(null);

  useEffect(() => {
    saveState(state);
    soundEngine.setMuted(state.muted);
    broadcastEngine.setEnabled(state.broadcastOn);
    broadcastEngine.setMuted(state.muted);
  }, [state]);

  // Global keyboard shortcut 'X' for X-Ray Threat Mode
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.key === 'x' || e.key === 'X') {
        setState((prev) => ({ ...prev, xrayOn: !prev.xrayOn }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const awardXp = useCallback((amount) => {
    if (!amount) return;
    setState((prev) => ({ ...prev, xp: prev.xp + amount }));
    setXpPop({ id: Date.now(), amount });
    setTimeout(() => setXpPop(null), 1500);
  }, []);

  const logBlunder = useCallback((category) => {
    if (!category) return;
    setState((prev) => {
      const entry = prev.dna[category] || { mistakes: 0, drilled: 0, mastery: 50, nextReviewAt: 0 };
      return {
        ...prev,
        dna: {
          ...prev.dna,
          [category]: {
            ...entry,
            mistakes: entry.mistakes + 1,
            mastery: Math.max(10, entry.mastery - 8),
            nextReviewAt: Date.now(),
          },
        },
      };
    });
  }, []);

  const incrementQuest = useCallback((metric) => {
    setState((prev) => ({
      ...prev,
      quests: {
        ...prev.quests,
        progress: {
          ...prev.quests.progress,
          [metric]: (prev.quests.progress?.[metric] || 0) + 1,
        },
      },
    }));
  }, []);

  const toggleXray = useCallback(() => {
    setState((prev) => ({ ...prev, xrayOn: !prev.xrayOn }));
  }, []);

  const cycleTheme = () => {
    const keys = Object.keys(BOARD_THEMES);
    const idx = keys.indexOf(state.boardTheme);
    const next = keys[(idx + 1) % keys.length];
    setState((prev) => ({ ...prev, boardTheme: next }));
  };

  const { current: rank, next: nextRank } = useMemo(() => getRankForXp(state.xp), [state.xp]);
  const multiplier = Math.min(3, 1 + Math.floor((state.streak || 0) / 2) * 0.5);
  const questCards = useMemo(() => getQuestCards(state.quests), [state.quests]);
  const claimableCount = questCards.filter((q) => q.completed && !q.claimed).length;
  const activeTheme = BOARD_THEMES[state.boardTheme] || BOARD_THEMES.midnight;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Sleek Cyber-Tactical Top HUD */}
      <header className="sticky top-0 z-50 border-b border-slate-800/80 bg-[#070a10]/85 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          {/* Brand + Rank */}
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 to-indigo-500 flex items-center justify-center shadow-[0_0_20px_rgba(34,211,238,0.35)]">
              <Shield className="w-5 h-5 text-slate-950 stroke-[2.5]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display font-bold text-sm sm:text-base tracking-wide text-white">
                  CHECKMATE PROTOCOL
                </h1>
                {xpPop && (
                  <span
                    key={xpPop.id}
                    className="px-1.5 py-0.5 rounded bg-emerald-500/25 border border-emerald-400/50 text-[11px] font-mono-num font-bold text-emerald-300 animate-bounce"
                  >
                    +{xpPop.amount} XP
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-[11px]">
                <span className={`font-semibold ${rank.color}`}>{rank.name}</span>
                <span className="text-slate-600">·</span>
                <span className="font-mono-num text-slate-300">{state.xp} XP</span>
                {nextRank && (
                  <div className="hidden sm:block w-20 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-cyan-400"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(((state.xp - rank.minXp) / (nextRank.minXp - rank.minXp)) * 100)
                        )}%`,
                      }}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Primary Navigation Tabs */}
          <nav className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-900/90 p-1 border border-slate-800 order-3 xl:order-2 w-full xl:w-auto justify-center">
            <button
              type="button"
              onClick={() => setMode('campaign')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mode === 'campaign'
                  ? 'bg-cyan-500 text-slate-950 shadow-[0_0_16px_rgba(34,211,238,0.3)]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Swords className="w-3.5 h-3.5" />
              <span>Campaign</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('openings')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mode === 'openings'
                  ? 'bg-emerald-500 text-slate-950 shadow-[0_0_16px_rgba(16,185,129,0.3)]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Openings</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('master')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mode === 'master'
                  ? 'bg-indigo-400 text-slate-950 shadow-[0_0_16px_rgba(129,140,248,0.35)]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Master Plan</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('sparring')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mode === 'sparring'
                  ? 'bg-cyan-500 text-slate-950 shadow-[0_0_16px_rgba(34,211,238,0.3)]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Bot className="w-3.5 h-3.5" />
              <span>Sparring</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('dna')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mode === 'dna'
                  ? 'bg-cyan-500 text-slate-950 shadow-[0_0_16px_rgba(34,211,238,0.3)]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Radar</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('blitz')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mode === 'blitz'
                  ? 'bg-amber-400 text-slate-950 shadow-[0_0_16px_rgba(251,191,36,0.35)]'
                  : 'text-amber-300 hover:text-amber-200'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Blitz 3m</span>
            </button>
          </nav>

          {/* Combo Flame, Autopsy, Quests, Theme, Broadcast, Audio */}
          <div className="flex items-center gap-1.5 order-2 xl:order-3">
            {/* PGN Autopsy Button */}
            <button
              type="button"
              onClick={() => setAutopsyOpen(true)}
              className="px-2.5 py-1.5 rounded-xl bg-rose-500/15 border border-rose-400/40 hover:border-rose-300 text-xs font-semibold text-rose-200 flex items-center gap-1.5 cursor-pointer"
              title="Paste PGN or FEN to turn blunders into Boss Fights"
            >
              <FileSearch className="w-3.5 h-3.5 text-rose-300" />
              <span className="hidden sm:inline">Autopsy</span>
            </button>
            {/* Combo Multiplier Pill */}
            <div
              className={`px-2.5 py-1.5 rounded-xl border text-xs font-mono-num font-bold flex items-center gap-1 ${
                state.streak >= 2
                  ? 'bg-amber-500/18 border-amber-400/50 text-amber-300'
                  : 'bg-slate-900/80 border-slate-800 text-slate-400'
              }`}
              title="Consecutive accurate moves multiply XP up to 3.0x"
            >
              <Flame
                className={`w-3.5 h-3.5 ${
                  state.streak >= 2 ? 'text-amber-400 animate-flame' : 'text-slate-500'
                }`}
              />
              <span>{multiplier.toFixed(1)}x</span>
            </div>

            {/* Quests Button */}
            <button
              type="button"
              onClick={() => setQuestsOpen(true)}
              className="relative px-2.5 py-1.5 rounded-xl bg-slate-900/85 border border-slate-700/70 hover:border-amber-400/50 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">Quests</span>
              {claimableCount > 0 && (
                <span className="w-4 h-4 rounded-full bg-amber-400 text-slate-950 text-[10px] font-bold flex items-center justify-center">
                  {claimableCount}
                </span>
              )}
            </button>

            {/* Theme Switcher */}
            <button
              type="button"
              onClick={cycleTheme}
              className="px-2.5 py-1.5 rounded-xl bg-slate-900/85 border border-slate-700/70 hover:border-cyan-400/50 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
              title={`Theme: ${activeTheme.name} (Click to switch)`}
            >
              <Palette className="w-3.5 h-3.5 text-cyan-300" />
              <span className="hidden md:inline">
                {activeTheme.id === 'walnut' ? 'Walnut' : activeTheme.name.split(' ')[0]}
              </span>
            </button>

            {/* Esports Broadcast Voice Toggle */}
            <button
              type="button"
              onClick={() => {
                setState((prev) => {
                  const nextOn = !prev.broadcastOn;
                  if (nextOn) {
                    broadcastEngine.setEnabled(true);
                    broadcastEngine.setMuted(prev.muted);
                    broadcastEngine.speak('Esports broadcast commentary online.', { priority: true });
                  }
                  return { ...prev, broadcastOn: nextOn };
                });
              }}
              className={`px-2 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                state.broadcastOn && !state.muted
                  ? 'bg-rose-500/20 border-rose-400/60 text-rose-200'
                  : 'bg-slate-900/85 border-slate-700/70 text-slate-300 hover:border-rose-400/40'
              }`}
              title="Esports Broadcast Mode (Web Speech API Voice Callouts)"
              aria-label="Toggle Esports Broadcast Audio"
            >
              <Radio className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{state.broadcastOn ? 'Cast ON' : 'Cast'}</span>
            </button>

            {/* Audio Mute */}
            <button
              type="button"
              onClick={() => setState((prev) => ({ ...prev, muted: !prev.muted }))}
              className="p-2 rounded-xl bg-slate-900/85 border border-slate-700/70 hover:border-slate-500 text-slate-300 cursor-pointer"
              aria-label={state.muted ? 'Unmute audio' : 'Mute audio'}
              title={state.muted ? 'Unmute Synth FX' : 'Mute Synth FX'}
            >
              {state.muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-cyan-300" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Stage */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-3 sm:py-4">
        {mode === 'campaign' && (
          <CampaignView
            state={state}
            setState={setState}
            xrayEnabled={state.xrayOn}
            onToggleXray={toggleXray}
            boardTheme={state.boardTheme}
            onAwardXp={awardXp}
            onLogBlunder={logBlunder}
            onIncrementQuest={incrementQuest}
          />
        )}

        {mode === 'openings' && (
          <OpeningSurvivalView
            state={state}
            setState={setState}
            boardTheme={state.boardTheme}
            xrayEnabled={state.xrayOn}
            onToggleXray={toggleXray}
            onAwardXp={awardXp}
            onLogBlunder={logBlunder}
          />
        )}

        {mode === 'master' && (
          <MasterPlanView
            state={state}
            setState={setState}
            boardTheme={state.boardTheme}
            xrayEnabled={state.xrayOn}
            onToggleXray={toggleXray}
            onAwardXp={awardXp}
          />
        )}

        {mode === 'sparring' && (
          <SparringView
            xrayEnabled={state.xrayOn}
            onToggleXray={toggleXray}
            boardTheme={state.boardTheme}
            onAwardXp={awardXp}
            onLogBlunder={logBlunder}
            onIncrementQuest={incrementQuest}
            setState={setState}
          />
        )}

        {mode === 'dna' && (
          <DnaLabView
            state={state}
            setState={setState}
            boardTheme={state.boardTheme}
            xrayEnabled={state.xrayOn}
            onToggleXray={toggleXray}
            onAwardXp={awardXp}
            onIncrementQuest={incrementQuest}
          />
        )}

        {mode === 'blitz' && (
          <BlitzGauntletView
            state={state}
            setState={setState}
            boardTheme={state.boardTheme}
            onAwardXp={awardXp}
          />
        )}
      </main>

      <QuestsModal
        isOpen={questsOpen}
        onClose={() => setQuestsOpen(false)}
        state={state}
        setState={setState}
        onAwardXp={awardXp}
      />

      <PgnAutopsyModal
        isOpen={autopsyOpen}
        onClose={() => setAutopsyOpen(false)}
        boardTheme={state.boardTheme}
        xrayEnabled={state.xrayOn}
        onToggleXray={toggleXray}
        onAwardXp={awardXp}
        onLogBlunder={logBlunder}
      />
    </div>
  );
}
