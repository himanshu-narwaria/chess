import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  HardDrive,
  Keyboard,
  Moon,
  Radio,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sun,
  Upload,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { BOARD_THEMES } from '../data/sparringData';
import { InspectorSheet } from './InspectorSheet';
import {
  getDefaultState,
  parseProgressBackup,
  triggerBackupDownload,
} from '../utils/storage';
import {
  applyServiceWorkerUpdate,
  checkForServiceWorkerUpdate,
} from '../utils/pwa';

export function SettingsSheet({
  isOpen,
  onClose,
  state,
  setState,
  storageInfo,
  isOnline,
  offlineReady,
  updateAvailable,
  swRegistration,
  onUpdateFound,
  canInstall = false,
  onInstallApp,
}) {
  const fileInputRef = useRef(null);
  const [backupMsg, setBackupMsg] = useState(null); // { tone: 'good'|'danger', text }
  const [confirmReset, setConfirmReset] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  const colorScheme = state.colorScheme === 'light' ? 'light' : 'dark';
  const totalStars = Object.values(state.starsByMission || {}).reduce((a, b) => a + b, 0);

  const handleExport = () => {
    triggerBackupDownload(state);
    setBackupMsg({
      tone: 'good',
      text: `Exported backup (${state.xp} XP, ${totalStars} Stars).`,
    });
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const restored = parseProgressBackup(text);
      setState(restored);
      const restoredStars = Object.values(restored.starsByMission || {}).reduce((a, b) => a + b, 0);
      setBackupMsg({
        tone: 'good',
        text: `Backup restored: ${restored.xp} XP & ${restoredStars} Stars loaded.`,
      });
    } catch (err) {
      setBackupMsg({
        tone: 'danger',
        text: err?.message || 'Could not import backup file.',
      });
    }
  };

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    const hasWaiting = await checkForServiceWorkerUpdate(swRegistration);
    setCheckingUpdate(false);
    if (hasWaiting) {
      onUpdateFound?.(swRegistration);
      setBackupMsg({ tone: 'good', text: 'New version downloaded — ready to reload.' });
    } else {
      setBackupMsg({ tone: 'good', text: 'You are on the latest offline build.' });
    }
  };

  const formatMb = (bytes) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

  return (
    <InspectorSheet
      isOpen={isOpen}
      onClose={() => {
        setConfirmReset(false);
        onClose?.();
      }}
      title="Settings & Data Safety"
      subtitle="Portable JSON backups, offline cache status, and preferences."
      badge={isOnline ? 'Online' : 'Offline Mode'}
    >
      {/* Data Safety & Backup */}
      <div className="matte-card rounded-[16px] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-semibold text-sm text-[var(--text-primary)]">
              Progress Backup (JSON)
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Move XP, Stars, Streaks & Blunder DNA between devices — zero signup.
            </p>
          </div>
          <span className="font-mono-num text-xs font-semibold text-[var(--accent-text)] shrink-0">
            {state.xp} XP
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="min-h-[44px] px-3 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium flex items-center justify-center gap-1.5 spring-transition transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Export JSON</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] px-3 rounded-full matte-inset hover:border-[var(--accent)] text-xs font-medium text-[var(--text-primary)] flex items-center justify-center gap-1.5 spring-transition transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4 shrink-0" />
            <span>Import JSON</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
            aria-label="Import progress backup JSON file"
          />
        </div>

        {backupMsg && (
          <div
            className={`rounded-[12px] p-2.5 text-xs border flex items-center gap-2 ${
              backupMsg.tone === 'danger'
                ? 'bg-[var(--danger-tint)] border-[var(--danger-border)] text-[var(--danger-text)]'
                : 'bg-[var(--success-tint)] border-[var(--success-border)] text-[var(--success-text)]'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{backupMsg.text}</span>
          </div>
        )}
      </div>

      {/* Offline PWA & Storage Persistence */}
      <div className="matte-card rounded-[16px] p-4 space-y-2.5">
        <div className="text-xs font-medium text-[var(--text-primary)] flex items-center gap-1.5">
          <HardDrive className="w-4 h-4 text-[var(--accent-text)]" />
          <span>Storage & Offline Availability</span>
        </div>

        <div className="space-y-1.5 text-xs">
          <div className="flex items-center justify-between matte-inset rounded-[10px] px-3 py-2">
            <span className="text-[var(--text-secondary)] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" /> Persistence
            </span>
            <span
              className={`font-mono-num font-medium ${
                storageInfo?.persisted ? 'text-[var(--success-text)]' : 'text-[var(--text-primary)]'
              }`}
            >
              {storageInfo?.persisted
                ? 'Protected (Persist ON)'
                : storageInfo?.supported
                  ? 'Local Storage'
                  : 'Standard'}
            </span>
          </div>

          <div className="flex items-center justify-between matte-inset rounded-[10px] px-3 py-2">
            <span className="text-[var(--text-secondary)] flex items-center gap-1.5">
              {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />} Network
            </span>
            <span
              className={`font-mono-num font-medium ${
                isOnline ? 'text-[var(--success-text)]' : 'text-[var(--warning-text)]'
              }`}
            >
              {isOnline ? 'Online' : 'Offline'}
              {offlineReady ? ' · Cached' : ''}
            </span>
          </div>

          {storageInfo?.quotaBytes > 0 && (
            <div className="flex items-center justify-between matte-inset rounded-[10px] px-3 py-2">
              <span className="text-[var(--text-secondary)]">Cache Footprint</span>
              <span className="font-mono-num text-[var(--text-primary)]">
                {formatMb(storageInfo.usageBytes)} / {formatMb(storageInfo.quotaBytes)}
              </span>
            </div>
          )}
        </div>

        {updateAvailable ? (
          <button
            type="button"
            onClick={() => applyServiceWorkerUpdate(swRegistration)}
            className="w-full min-h-[44px] rounded-full bg-[var(--success)] text-slate-950 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Update Available — Reload</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handleCheckUpdate}
            disabled={checkingUpdate || !swRegistration}
            className="w-full min-h-[44px] rounded-full matte-inset hover:border-[var(--border-strong)] disabled:opacity-50 text-xs font-medium text-[var(--text-primary)] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
            <span>{checkingUpdate ? 'Checking…' : 'Check for Updates'}</span>
          </button>
        )}

        {canInstall && (
          <button
            type="button"
            onClick={onInstallApp}
            className="w-full min-h-[44px] rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Smartphone className="w-4 h-4" />
            <span>Install App for Offline Play</span>
          </button>
        )}
      </div>

      {/* Keyboard Shortcuts Reference */}
      <div className="matte-card rounded-[16px] p-4 space-y-2">
        <div className="text-xs font-medium text-[var(--text-primary)] flex items-center gap-1.5">
          <Keyboard className="w-4 h-4 text-[var(--accent-text)]" />
          <span>Keyboard Shortcuts</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5 text-xs">
          {[
            ['Cmd/Ctrl + Z', 'Undo / Reset'],
            ['H', 'Socratic Hint'],
            ['X', 'X-Ray Vision'],
            ['R', 'Restart Board'],
          ].map(([key, desc]) => (
            <div key={key} className="matte-inset rounded-[10px] px-2.5 py-2 flex items-center justify-between gap-2">
              <span className="font-mono-num font-semibold text-[var(--accent-text)]">{key}</span>
              <span className="text-[var(--text-secondary)] truncate">{desc}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Appearance & Audio Preferences */}
      <div className="matte-card rounded-[16px] p-4 space-y-3">
        <div className="text-xs font-medium text-[var(--text-primary)]">Appearance & Audio</div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() =>
              setState((prev) => ({
                ...prev,
                colorScheme: prev.colorScheme === 'light' ? 'dark' : 'light',
              }))
            }
            className="min-h-[44px] px-3 rounded-[12px] matte-inset hover:border-[var(--accent)] text-xs font-medium text-[var(--text-primary)] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {colorScheme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span>{colorScheme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
          </button>

          <button
            type="button"
            onClick={() => setState((prev) => ({ ...prev, muted: !prev.muted }))}
            className="min-h-[44px] px-3 rounded-[12px] matte-inset hover:border-[var(--accent)] text-xs font-medium text-[var(--text-primary)] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {state.muted ? (
              <VolumeX className="w-4 h-4 text-[var(--danger-text)]" />
            ) : (
              <Volume2 className="w-4 h-4 text-[var(--accent-text)]" />
            )}
            <span>{state.muted ? 'Sound Muted' : 'Sound Active'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setState((prev) => ({ ...prev, broadcastOn: !prev.broadcastOn }))}
          className={`w-full min-h-[44px] px-3 rounded-[12px] border text-xs font-medium flex items-center justify-between cursor-pointer ${
            state.broadcastOn
              ? 'bg-[var(--accent-tint)] border-[var(--accent-border)] text-[var(--accent-text)]'
              : 'matte-inset text-[var(--text-primary)]'
          }`}
        >
          <span className="flex items-center gap-1.5">
            <Radio className="w-4 h-4" /> Esports Broadcast Voice
          </span>
          <span className="font-mono-num">{state.broadcastOn ? 'ON' : 'OFF'}</span>
        </button>

        {/* Board Themes */}
        <div className="space-y-1.5">
          <div className="text-[11px] text-[var(--text-secondary)]">Board Surface</div>
          <div className="grid grid-cols-3 gap-1.5">
            {Object.values(BOARD_THEMES).map((theme) => {
              const active = state.boardTheme === theme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => setState((prev) => ({ ...prev, boardTheme: theme.id }))}
                  className={`min-h-[44px] px-2 rounded-[12px] border text-[11px] font-medium flex flex-col items-center justify-center gap-1 cursor-pointer ${
                    active
                      ? 'bg-[var(--accent-tint)] border-[var(--accent-border)] text-[var(--accent-text)]'
                      : 'matte-inset text-[var(--text-secondary)]'
                  }`}
                >
                  <div className="flex rounded overflow-hidden border border-black/15">
                    <span className="w-3 h-3" style={{ backgroundColor: theme.light }} />
                    <span className="w-3 h-3" style={{ backgroundColor: theme.dark }} />
                  </div>
                  <span className="truncate max-w-full">{theme.name.split(' ')[0]}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Safe Reset Progress */}
      <div className="matte-card rounded-[16px] p-4">
        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="w-full min-h-[44px] rounded-full matte-inset text-xs font-medium text-[var(--danger-text)] hover:border-[var(--danger-border)] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Local Progress…</span>
          </button>
        ) : (
          <div className="space-y-2">
            <p className="text-xs text-[var(--danger-text)] font-medium text-center">
              Erase all XP, Stars & DNA stats? Export JSON first if you want a backup.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[44px] rounded-full matte-inset text-xs font-medium text-[var(--text-primary)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setState(getDefaultState());
                  setConfirmReset(false);
                  setBackupMsg({ tone: 'good', text: 'Local progress reset cleanly.' });
                }}
                className="min-h-[44px] rounded-full bg-[var(--danger)] text-white text-xs font-semibold cursor-pointer"
              >
                Confirm Reset
              </button>
            </div>
          </div>
        )}
      </div>
    </InspectorSheet>
  );
}
