/**
 * PWA lifecycle helpers: persistent storage protection, SW registration,
 * verified WASM cache check, install prompt capture, and update prompts.
 */

let deferredInstallPrompt = null;

export async function initPersistentStorage() {
  if (typeof navigator === 'undefined' || !navigator.storage) {
    return { supported: false, persisted: false, usageBytes: 0, quotaBytes: 0 };
  }

  let persisted = false;
  try {
    if (typeof navigator.storage.persisted === 'function') {
      persisted = await navigator.storage.persisted();
    }
    if (!persisted && typeof navigator.storage.persist === 'function') {
      persisted = await navigator.storage.persist();
    }
  } catch {
    persisted = false;
  }

  let usageBytes = 0;
  let quotaBytes = 0;
  try {
    if (typeof navigator.storage.estimate === 'function') {
      const est = await navigator.storage.estimate();
      usageBytes = est?.usage || 0;
      quotaBytes = est?.quota || 0;
    }
  } catch {
    // Ignore storage quota estimate restrictions
  }

  return { supported: true, persisted, usageBytes, quotaBytes };
}

export async function verifyOfflineReady() {
  if (typeof window === 'undefined' || !('caches' in window)) return false;
  try {
    const [shellHit, wasmHit] = await Promise.all([
      caches.match('./index.html') || caches.match('./'),
      caches.match('./engine/stockfish-19-lite-single.wasm'),
    ]);
    return Boolean(shellHit && wasmHit);
  } catch {
    return false;
  }
}

export function subscribeInstallPrompt(onChange) {
  if (typeof window === 'undefined') return () => {};

  const onBeforeInstall = (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    onChange?.(true);
  };
  const onAppInstalled = () => {
    deferredInstallPrompt = null;
    onChange?.(false);
  };

  window.addEventListener('beforeinstallprompt', onBeforeInstall);
  window.addEventListener('appinstalled', onAppInstalled);
  onChange?.(Boolean(deferredInstallPrompt));

  return () => {
    window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    window.removeEventListener('appinstalled', onAppInstalled);
  };
}

export async function triggerInstallPrompt() {
  if (!deferredInstallPrompt) return 'unavailable';
  try {
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    return choice?.outcome || 'dismissed';
  } catch {
    return 'error';
  }
}

export function registerServiceWorker({ onUpdateAvailable, onOfflineReady } = {}) {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return () => {};
  }

  if (import.meta.env.DEV) {
    return () => {};
  }

  let cancelled = false;
  let refreshing = false;
  const hadController = Boolean(navigator.serviceWorker.controller);

  const onControllerChange = () => {
    // Only reload when replacing an existing active SW, never on first-install claim
    if (!hadController || refreshing) return;
    refreshing = true;
    window.location.reload();
  };

  navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

  const register = async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
      if (cancelled) return;

      const emitOfflineStatus = async () => {
        const cachedAll = await verifyOfflineReady();
        if (!cancelled && (cachedAll || navigator.serviceWorker.controller)) {
          onOfflineReady?.(reg, cachedAll);
        }
      };

      if (reg.waiting && navigator.serviceWorker.controller) {
        onUpdateAvailable?.(reg);
      } else if (navigator.serviceWorker.controller) {
        await emitOfflineStatus();
      }

      reg.addEventListener('updatefound', () => {
        const newWorker = reg.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', async () => {
          if (newWorker.state === 'installed') {
            if (navigator.serviceWorker.controller) {
              onUpdateAvailable?.(reg);
            } else {
              await emitOfflineStatus();
            }
          }
        });
      });
    } catch {
      // Gracefully continue if Service Workers are restricted
    }
  };

  if (document.readyState === 'complete') {
    register();
  } else {
    window.addEventListener('load', register, { once: true });
  }

  return () => {
    cancelled = true;
    navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
  };
}

export function applyServiceWorkerUpdate(registration) {
  if (registration?.waiting) {
    registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    return true;
  }
  window.location.reload();
  return false;
}

export async function checkForServiceWorkerUpdate(registration) {
  if (!registration || typeof registration.update !== 'function') return false;
  try {
    await registration.update();
    return Boolean(registration.waiting);
  } catch {
    return false;
  }
}
