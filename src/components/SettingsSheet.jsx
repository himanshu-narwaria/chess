import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Moon,
  Radio,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Upload,
  Volume2,
} from 'lucide-react';
import { BOARD_THEMES } from '../data/sparringData';
import { InspectorSheet } from './InspectorSheet';
import { MenuRow } from './PlayShell';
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

  const totalStars = Object.values(state.starsByMission || {}).reduce((a, b) => a + b, 0);

  const handleExport = () => {
    triggerBackupDownload(state);
    setBackupMsg({
      tone: 'good',
      text: `Saved ${state.xp} XP and ${totalStars} stars.`,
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
        text: `Restored ${restored.xp} XP and ${restoredStars} stars.`,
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
      setBackupMsg({ tone: 'good', text: 'A new version is ready.' });
    } else {
      setBackupMsg({ tone: 'good', text: 'You have the latest version.' });
    }
  };

  return (
    <InspectorSheet
      isOpen={isOpen}
      onClose={() => {
        setConfirmReset(false);
        onClose?.();
      }}
      title="Settings"
    >
      <div className="menu-group">
        <MenuRow
          icon={Moon}
          label="Dark appearance"
          checked={state.colorScheme !== 'light'}
          onClick={() => setState((prev) => ({ ...prev, colorScheme: prev.colorScheme === 'light' ? 'dark' : 'light' }))}
        />
        <MenuRow
          icon={Volume2}
          label="Sound"
          checked={!state.muted}
          onClick={() => setState((prev) => ({ ...prev, muted: !prev.muted }))}
        />
        <MenuRow
          icon={Radio}
          label="Spoken commentary"
          detail="Calls out checks, blunders and big moves"
          checked={state.broadcastOn}
          onClick={() => setState((prev) => ({ ...prev, broadcastOn: !prev.broadcastOn }))}
        />
      </div>

      <section aria-labelledby="board-colors">
        <h3 id="board-colors" className="section-title">
          Board
        </h3>
        <div role="radiogroup" aria-labelledby="board-colors" className="segmented">
          {Object.values(BOARD_THEMES).map((theme) => (
            <button
              key={theme.id}
              type="button"
              role="radio"
              aria-checked={state.boardTheme === theme.id}
              onClick={() => setState((prev) => ({ ...prev, boardTheme: theme.id }))}
            >
              <span aria-hidden="true" className="inline-flex rounded overflow-hidden mr-2 align-[-2px]">
                <span className="w-3.5 h-3.5" style={{ backgroundColor: theme.light }} />
                <span className="w-3.5 h-3.5" style={{ backgroundColor: theme.dark }} />
              </span>
              {theme.name}
            </button>
          ))}
        </div>
      </section>

      <section aria-labelledby="shortcuts">
        <h3 id="shortcuts" className="section-title">
          Keyboard
        </h3>
        <dl className="menu-group text-sm">
          {[
            ['Arrows, Enter', 'Move a piece'],
            ['H', 'Hint'],
            ['X', 'Show threats'],
            ['Ctrl Z', 'Take back'],
          ].map(([key, what]) => (
            <div key={key} className="flex justify-between px-4 py-2.5 border-b last:border-0 border-[var(--border-hairline)]">
              <dt className="text-[var(--text-secondary)]">{what}</dt>
              <dd className="font-medium text-[var(--text-primary)]">{key}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Data Safety & Backup */}
      <div className="matte-card rounded-[16px] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-semibold text-[15px] text-[var(--text-primary)]">
              Back up your progress
            </h3>
            <p className="text-[13px] text-[var(--text-secondary)]">
              Save a file here, open it on another device.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="primary-button inline-flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Save backup</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="action-button bg-[var(--surface-elevated)]"
          >
            <Upload className="w-4 h-4 shrink-0" />
            <span>Restore</span>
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

      {/* Offline and updates */}
      <div className="matte-card rounded-[16px] p-4 space-y-2.5">
        <p className="text-sm text-[var(--text-secondary)]">
          {offlineReady ? 'Ready to play offline.' : 'Getting ready for offline play.'}{' '}
          {!isOnline && 'You’re offline now; progress is saved on this device.'}
        </p>
        {updateAvailable ? (
          <button
            type="button"
            onClick={() => applyServiceWorkerUpdate(swRegistration)}
            className="primary-button w-full inline-flex items-center justify-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Update and reload</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handleCheckUpdate}
            disabled={checkingUpdate || !swRegistration}
            className="action-button bg-[var(--surface-elevated)] w-full"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
            <span>{checkingUpdate ? 'Checking…' : 'Check for updates'}</span>
          </button>
        )}

        {canInstall && (
          <button
            type="button"
            onClick={onInstallApp}
            className="primary-button w-full inline-flex items-center justify-center gap-2"
          >
            <Smartphone className="w-4 h-4" />
            <span>Install the app</span>
          </button>
        )}
      </div>

      {/* Safe Reset Progress */}
      <div className="matte-card rounded-[16px] p-4">
        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="action-button bg-[var(--surface-elevated)] w-full"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Erase all progress</span>
          </button>
        ) : (
          <div className="space-y-2">
            <p className="text-sm text-[var(--danger-text)]">
              This erases your XP, stars and stats for good. Save a backup first if you might want them.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="action-button bg-[var(--surface-elevated)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setState(getDefaultState());
                  setConfirmReset(false);
                  setBackupMsg({ tone: 'good', text: 'Progress erased.' });
                }}
                className="action-button bg-[var(--surface-elevated)] danger"
              >
                Erase
              </button>
            </div>
          </div>
        )}
      </div>
    </InspectorSheet>
  );
}
