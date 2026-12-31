import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BookOpen,
  Bot,
  Compass,
  FileSearch,
  Flame,
  Moon,
  Palette,
  Radio,
  RefreshCw,
  Settings,
  Shield,
  Sun,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
  WifiOff,
  Zap,
} from 'lucide-react';
import { BOARD_THEMES, getRankForXp } from './data/sparringData';
import { getQuestCards, loadState, saveState } from './utils/storage';
import { soundEngine } from './utils/soundEngine';
import { broadcastEngine } from './utils/broadcastEngine';
import {
  applyServiceWorkerUpdate,
  initPersistentStorage,
  registerServiceWorker,
  subscribeInstallPrompt,
  triggerInstallPrompt,
} from './utils/pwa';
import { CampaignView } from './components/CampaignView';
import { OpeningSurvivalView } from './components/OpeningSurvivalView';
import { MasterPlanView } from './components/MasterPlanView';
import { SparringView } from './components/SparringView';
import { DnaLabView } from './components/DnaLabView';
import { BlitzGauntletView } from './components/BlitzGauntletView';
import { QuestsModal } from './components/QuestsModal';
import { PgnAutopsyModal } from './components/PgnAutopsyModal';
import { SettingsSheet } from './components/SettingsSheet';

const NAV_MODES = [
  { id: 'campaign', label: 'Campaign', icon: Swords },
  { id: 'openings', label: 'Openings', icon: Compass },
  { id: 'master', label: 'Master Plan', icon: BookOpen },
  { id: 'sparring', label: 'Sparring', icon: Bot },
  { id: 'dna', label: 'Radar', icon: Activity },
  { id: 'blitz', label: 'Blitz 3m', icon: Zap },
];

export default function App() {
  const [state, setState] = useState(() => loadState());
  const [mode, setMode] = useState('campaign');
  const [questsOpen, setQuestsOpen] = useState(false);
  const [autopsyOpen, setAutopsyOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [xpPop, setXpPop] = useState(null);

  // Offline PWA & Persistent Storage state
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlineNoticeDismissed, setOfflineNoticeDismissed] = useState(false);
  const [storageInfo, setStorageInfo] = useState({ supported: false, persisted: false });
  const [swRegistration, setSwRegistration] = useState(null);
  const [offlineReady, setOfflineReady] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [canInstall, setCanInstall] = useState(false);

  const openModal = useCallback((target) => {
    setQuestsOpen(target === 'quests');
    setAutopsyOpen(target === 'autopsy');
    setSettingsOpen(target === 'settings');
  }, []);

  const colorScheme = state.colorScheme === 'light' ? 'light' : 'dark';

  useEffect(() => {
    saveState(state);
    soundEngine.setMuted(state.muted);
    broadcastEngine.setEnabled(state.broadcastOn);
    broadcastEngine.setMuted(state.muted);
    document.documentElement.dataset.theme = colorScheme;
    document.documentElement.classList.toggle('dark', colorScheme === 'dark');

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', colorScheme === 'light' ? '#F5F5F7' : '#0A0A0C');
    }
  }, [state, colorScheme]);

  // Persistent storage + Service Worker lifecycle + online/offline status
  useEffect(() => {
    initPersistentStorage().then((info) => setStorageInfo(info));

    const cleanupSw = registerServiceWorker({
      onOfflineReady: (reg) => {
        setSwRegistration(reg);
        setOfflineReady(true);
      },
      onUpdateAvailable: (reg) => {
        setSwRegistration(reg);
        setUpdateAvailable(true);
      },
    });

    const cleanupInstall = subscribeInstallPrompt(setCanInstall);
    const onOnline = () => {
      setIsOnline(true);
      setOfflineNoticeDismissed(false);
    };
    const onOffline = () => {
      setIsOnline(false);
      setOfflineNoticeDismissed(false);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      cleanupSw();
      cleanupInstall();
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Global Keyboard Shortcuts: Cmd/Ctrl+Z (Undo), H (Hint), X (X-Ray), R (Reset)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (questsOpen || autopsyOpen || settingsOpen) return;

      const key = e.key.toLowerCase();
      if ((e.metaKey || e.ctrlKey) && key === 'z') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('protocol:undo'));
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (key === 'x') {
        setState((prev) => ({ ...prev, xrayOn: !prev.xrayOn }));
      } else if (key === 'h') {
        window.dispatchEvent(new CustomEvent('protocol:hint'));
      } else if (key === 'r') {
        window.dispatchEvent(new CustomEvent('protocol:reset'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [questsOpen, autopsyOpen, settingsOpen]);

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

  const toggleColorScheme = () => {
    setState((prev) => ({
      ...prev,
      colorScheme: prev.colorScheme === 'light' ? 'dark' : 'light',
    }));
  };

  const cycleTheme = () => {
    const keys = Object.keys(BOARD_THEMES);
    const idx = keys.indexOf(state.boardTheme);
    const next = keys[(idx + 1) % keys.length];
    setState((prev) => ({ ...prev, boardTheme: next }));
  };

  const { current: rank } = useMemo(() => getRankForXp(state.xp), [state.xp]);
  const multiplier = Math.min(3, 1 + Math.floor((state.streak || 0) / 2) * 0.5);
  const questCards = useMemo(() => getQuestCards(state.quests), [state.quests]);
  const claimableCount = questCards.filter((q) => q.completed && !q.claimed).length;
  const activeTheme = BOARD_THEMES[state.boardTheme] || BOARD_THEMES.midnight;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Floating Liquid Glass Navigation Capsule */}
      <header className="sticky top-0 z-50 px-3 sm:px-6 pt-2.5 sm:pt-3 pb-1.5 pointer-events-none">
        <div className="liquid-glass pointer-events-auto max-w-6xl mx-auto rounded-[24px] xl:rounded-full px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2.5">
          {/* Identity + Rank/XP */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-full bg-[var(--accent)] text-white flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4 stroke-[2.2]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-display font-semibold text-sm sm:text-[15px] text-[var(--text-primary)] truncate">
                  CHECKMATE PROTOCOL
                </h1>
                {xpPop && (
                  <span
                    key={xpPop.id}
                    className="px-2 py-0.5 rounded-full bg-[var(--success-tint)] text-[var(--success-text)] text-[11px] font-mono-num font-semibold"
                  >
                    +{xpPop.amount}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                <span className={`font-medium truncate ${rank.color}`}>{rank.name}</span>
                <span>·</span>
                <span className="font-mono-num text-[var(--text-primary)] font-medium">
                  {state.xp} XP
                </span>
                {state.streak >= 2 && (
                  <>
                    <span>·</span>
                    <span className="font-mono-num text-[var(--warning-text)] inline-flex items-center gap-0.5 font-medium">
                      <Flame className="w-3 h-3" /> {multiplier.toFixed(1)}x
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Primary Segmented Control */}
          <nav
            aria-label="Primary Modes"
            className="order-3 xl:order-2 w-full xl:w-auto grid grid-cols-3 sm:inline-flex items-center gap-1 matte-inset rounded-[20px] sm:rounded-full p-1"
          >
            {NAV_MODES.map((item) => {
              const Icon = item.icon;
              const active = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMode(item.id)}
                  className={`min-h-[44px] px-2.5 sm:px-3.5 rounded-[14px] sm:rounded-full text-xs font-medium flex items-center justify-center gap-1.5 spring-transition transition-all cursor-pointer ${
                    active
                      ? 'bg-[var(--accent)] text-white shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Compact Floating Utilities */}
          <div className="flex flex-wrap items-center gap-1 order-2 xl:order-3">
            <button
              type="button"
              onClick={() => openModal('autopsy')}
              className="min-h-[44px] min-w-[44px] px-3 rounded-full matte-inset hover:border-[var(--accent)] text-xs font-medium text-[var(--text-primary)] flex items-center justify-center gap-1.5 spring-transition transition-colors cursor-pointer"
              title="Open PGN Autopsy Sheet"
              aria-label="Autopsy"
            >
              <FileSearch className="w-4 h-4 text-[var(--danger-text)]" />
              <span className="hidden sm:inline">Autopsy</span>
            </button>

            <button
              type="button"
              onClick={() => openModal('quests')}
              className="relative min-h-[44px] min-w-[44px] px-3 rounded-full matte-inset hover:border-[var(--accent)] text-xs font-medium text-[var(--text-primary)] flex items-center justify-center gap-1.5 spring-transition transition-colors cursor-pointer"
              title="Rank Ladder & Daily Quests"
              aria-label="Quests"
            >
              <Trophy className="w-4 h-4 text-[var(--warning-text)]" />
              <span className="hidden lg:inline">Quests</span>
              {claimableCount > 0 && (
                <span className="w-4 h-4 rounded-full bg-[var(--accent)] text-white text-[10px] font-mono-num font-bold flex items-center justify-center">
                  {claimableCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={cycleTheme}
              className="min-h-[44px] min-w-[44px] px-2.5 rounded-full matte-inset hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              title={`Board Theme: ${activeTheme.name}`}
              aria-label={`Switch board theme (${activeTheme.name})`}
            >
              <Palette className="w-4 h-4 text-[var(--accent-text)]" />
            </button>

            <button
              type="button"
              onClick={toggleColorScheme}
              className="min-h-[44px] min-w-[44px] rounded-full matte-inset hover:border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center cursor-pointer transition-colors"
              title={colorScheme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-label={colorScheme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {colorScheme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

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
              className={`min-h-[44px] min-w-[44px] px-2.5 rounded-full text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer spring-transition transition-all ${
                state.broadcastOn && !state.muted
                  ? 'bg-[var(--accent)] text-white'
                  : 'matte-inset text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
              title="Esports Broadcast Audio"
              aria-label="Toggle Esports Broadcast Audio"
              aria-pressed={Boolean(state.broadcastOn && !state.muted)}
            >
              <Radio className="w-4 h-4" />
              <span className="hidden md:inline">{state.broadcastOn ? 'Cast ON' : 'Cast'}</span>
            </button>

            <button
              type="button"
              onClick={() => setState((prev) => ({ ...prev, muted: !prev.muted }))}
              className="min-h-[44px] min-w-[44px] rounded-full matte-inset hover:border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center cursor-pointer transition-colors"
              aria-label={state.muted ? 'Unmute audio' : 'Mute audio'}
              title={state.muted ? 'Unmute Sound' : 'Mute Sound'}
            >
              {state.muted ? (
                <VolumeX className="w-4 h-4 text-[var(--danger-text)]" />
              ) : (
                <Volume2 className="w-4 h-4 text-[var(--accent-text)]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => openModal(settingsOpen ? null : 'settings')}
              className={`min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center cursor-pointer spring-transition transition-colors ${
                settingsOpen
                  ? 'bg-[var(--accent)] text-white'
                  : 'matte-inset text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
              aria-label="Settings and Backup"
              title="Settings, Offline Status & JSON Backup"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Calm Board-First Main Canvas */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-3 sm:px-6 pt-2 pb-10">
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

      {/* Non-Intrusive Offline & SW Update Liquid Glass Toasts */}
      {(!isOnline && !offlineNoticeDismissed) || updateAvailable ? (
        <div className="fixed bottom-4 right-4 z-[70] flex flex-col items-end gap-2 pointer-events-none max-w-[calc(100vw-24px)]">
          {!isOnline && !offlineNoticeDismissed && (
            <div
              role="status"
              className="liquid-glass pointer-events-auto rounded-full pl-3.5 pr-1 py-1 flex items-center gap-1.5 text-xs text-[var(--text-primary)] animate-sheet-up"
            >
              <WifiOff className="w-3.5 h-3.5 text-[var(--warning-text)] shrink-0" />
              <span>Offline · Saved Locally</span>
              <button
                type="button"
                onClick={() => setOfflineNoticeDismissed(true)}
                aria-label="Dismiss offline notice"
                className="min-w-[44px] min-h-[44px] rounded-full hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)] flex items-center justify-center cursor-pointer"
              >
                ×
              </button>
            </div>
          )}

          {updateAvailable && (
            <div
              role="status"
              className="liquid-glass pointer-events-auto rounded-full pl-4 pr-1.5 py-1.5 flex items-center gap-3 text-xs text-[var(--text-primary)] animate-sheet-up"
            >
              <span className="font-medium">Update Available</span>
              <button
                type="button"
                onClick={() => applyServiceWorkerUpdate(swRegistration)}
                className="min-h-[44px] px-4 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reload</span>
              </button>
            </div>
          )}
        </div>
      ) : null}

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

      <SettingsSheet
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        state={state}
        setState={setState}
        storageInfo={storageInfo}
        isOnline={isOnline}
        offlineReady={offlineReady}
        updateAvailable={updateAvailable}
        swRegistration={swRegistration}
        canInstall={canInstall}
        onInstallApp={async () => {
          const outcome = await triggerInstallPrompt();
          if (outcome === 'accepted') setCanInstall(false);
        }}
        onUpdateFound={(reg) => {
          setSwRegistration(reg);
          setUpdateAvailable(true);
        }}
      />
    </div>
  );
}
