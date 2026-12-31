import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, WifiOff, X } from 'lucide-react';
import { AppContext } from './context';
import { MASTER_PLANS, OPENING_SYSTEMS } from './data/phase3Data';
import { createGame } from './engine/game';
import { useRoute } from './hooks/useRoute';
import { loadState, saveState } from './utils/storage';
import { soundEngine } from './utils/soundEngine';
import { broadcastEngine } from './utils/broadcastEngine';
import {
  applyServiceWorkerUpdate,
  initPersistentStorage,
  registerServiceWorker,
  subscribeInstallPrompt,
  triggerInstallPrompt,
} from './utils/pwa';
import { HomeView } from './components/HomeView';
import { NewGameView } from './components/NewGameView';
import { SparringView } from './components/SparringView';
import { CampaignView } from './components/CampaignView';
import { BlitzGauntletView } from './components/BlitzGauntletView';
import { OpeningSurvivalView, OpeningsPicker } from './components/OpeningSurvivalView';
import { MasterPicker, MasterPlanView } from './components/MasterPlanView';
import { ReviewView } from './components/ReviewView';
import { DnaLabView } from './components/DnaLabView';
import { QuestsModal } from './components/QuestsModal';
import { SettingsSheet } from './components/SettingsSheet';

export default function App() {
  const [state, setState] = useState(() => loadState());
  const { screen, param, navigate, goBack } = useRoute();
  const [questsOpen, setQuestsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Offline PWA & Persistent Storage state
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlineNoticeDismissed, setOfflineNoticeDismissed] = useState(false);
  const [swRegistration, setSwRegistration] = useState(null);
  const [offlineReady, setOfflineReady] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [canInstall, setCanInstall] = useState(false);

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
    initPersistentStorage();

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

  // Shortcuts: Ctrl/Cmd+Z take back, H hint, X threats, R restart. Ignored while a sheet is open.
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (document.querySelector('[role="dialog"]')) return;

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
  }, []);

  const awardXp = useCallback((amount) => {
    if (!amount) return;
    setState((prev) => ({ ...prev, xp: prev.xp + amount }));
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

  const appActions = useMemo(
    () => ({
      goBack,
      xrayOn: state.xrayOn,
      muted: state.muted,
      toggleXray: () => setState((prev) => ({ ...prev, xrayOn: !prev.xrayOn })),
      toggleMuted: () => setState((prev) => ({ ...prev, muted: !prev.muted })),
    }),
    [goBack, state.xrayOn, state.muted]
  );

  const startGame = useCallback(
    (botId, color) => {
      setState((prev) => ({ ...prev, game: createGame(botId, color) }));
      navigate('play', { replace: true });
    },
    [navigate]
  );

  const training = {
    state,
    setState,
    boardTheme: state.boardTheme,
    xrayEnabled: state.xrayOn,
    onAwardXp: awardXp,
    onLogBlunder: logBlunder,
    onIncrementQuest: incrementQuest,
    onBack: goBack,
  };

  const renderScreen = () => {
    switch (screen) {
      case 'play':
        if (!state.game) return <NewGameView state={state} onStart={startGame} />;
        return (
          <SparringView
            key={state.game.id}
            {...training}
            onRematch={() => startGame(state.game.botId, state.game.color)}
            onNewGame={() => navigate('new', { replace: true })}
            onReview={() => navigate('review/latest')}
          />
        );
      case 'new':
        return <NewGameView state={state} onStart={startGame} />;
      case 'campaign':
        return <CampaignView {...training} />;
      case 'blitz':
        return <BlitzGauntletView {...training} />;
      case 'openings': {
        const system = OPENING_SYSTEMS.find((s) => s.id === param);
        if (!system) return <OpeningsPicker state={state} onPick={(id) => navigate(`openings/${id}`)} />;
        return <OpeningSurvivalView key={system.id} system={system} {...training} />;
      }
      case 'master': {
        const game = MASTER_PLANS.find((g) => g.id === param);
        if (!game) return <MasterPicker state={state} onPick={(id) => navigate(`master/${id}`)} />;
        return <MasterPlanView key={game.id} game={game} {...training} />;
      }
      case 'review':
        return <ReviewView autoStart={param === 'latest'} {...training} />;
      case 'progress':
        return (
          <DnaLabView
            {...training}
            drilling={param === 'practice'}
            onOpenDrill={() => navigate('progress/practice')}
            onOpenQuests={() => setQuestsOpen(true)}
          />
        );
      default:
        return <HomeView state={state} onOpen={navigate} onOpenSettings={() => setSettingsOpen(true)} />;
    }
  };

  return (
    <AppContext.Provider value={appActions}>
      <main className="app-main">{renderScreen()}</main>

      {/* Offline and update notices */}
      {(!isOnline && !offlineNoticeDismissed) || updateAvailable ? (
        <div className="fixed bottom-20 sm:bottom-4 right-3 sm:right-4 z-[70] flex flex-col items-end gap-2 pointer-events-none max-w-[calc(100vw-24px)]">
          {!isOnline && !offlineNoticeDismissed && (
            <div
              role="status"
              className="liquid-glass pointer-events-auto rounded-full pl-3.5 pr-1 py-1 flex items-center gap-1.5 text-xs text-[var(--text-primary)] animate-sheet-up"
            >
              <WifiOff className="w-3.5 h-3.5 text-[var(--warning-text)] shrink-0" />
              <span>You’re offline. Everything still works.</span>
              <button
                type="button"
                onClick={() => setOfflineNoticeDismissed(true)}
                aria-label="Dismiss offline notice"
                className="min-w-[44px] min-h-[44px] rounded-full hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {updateAvailable && (
            <div
              role="status"
              className="liquid-glass pointer-events-auto rounded-full pl-4 pr-1.5 py-1.5 flex items-center gap-3 text-xs text-[var(--text-primary)] animate-sheet-up"
            >
              <span className="font-medium">Update ready</span>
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

      <SettingsSheet
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        state={state}
        setState={setState}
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
    </AppContext.Provider>
  );
}
