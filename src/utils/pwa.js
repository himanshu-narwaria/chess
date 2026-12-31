/**
 * PWA lifecycle helpers: persistent storage protection, SW registration,
 * update prompts, and live offline/online detection.
 */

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

export function registerServiceWorker({ onUpdateAvailable, onOfflineReady } = {}) {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return () => {};
  }

  // Avoid caching Vite HMR/dev chunks during `vite dev`
  if (import.meta.env.DEV) {
    return () => {};
  }

  let cancelled = false;
  let refreshing = false;

  const onControllerChange = () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  };

  navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

  const register = async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
      if (cancelled) return;

      if (reg.waiting && navigator.serviceWorker.controller) {
        onUpdateAvailable?.(reg);
      } else if (navigator.serviceWorker.controller) {
        onOfflineReady?.(reg);
      }

      reg.addEventListener('updatefound', () => {
        const newWorker = reg.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed') {
            if (navigator.serviceWorker.controller) {
              onUpdateAvailable?.(reg);
            } else {
              onOfflineReady?.(reg);
            }
          }
        });
      });
    } catch {
      // Gracefully continue if browser environment restricts Service Workers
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
