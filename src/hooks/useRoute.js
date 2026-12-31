import { useCallback, useEffect, useState } from 'react';

const SCREENS = new Set([
  'home',
  'new',
  'play',
  'campaign',
  'blitz',
  'openings',
  'master',
  'review',
  'progress',
]);

function parseHash() {
  const [screen, param] = window.location.hash.replace(/^#\/?/, '').split('/');
  return SCREENS.has(screen) ? { screen, param: param || null } : { screen: 'home', param: null };
}

function toUrl(path) {
  return path === 'home' ? '#/' : `#/${path}`;
}

/**
 * Hash routing, so the browser and phone back buttons leave a game the way
 * players expect. `depth` counts in-app steps: goBack() only uses real history
 * when there is an in-app page to return to.
 */
export function useRoute() {
  const [route, setRoute] = useState(parseHash);

  useEffect(() => {
    const sync = () => setRoute(parseHash());
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  const navigate = useCallback((path, { replace = false } = {}) => {
    const depth = window.history.state?.depth || 0;
    if (replace) window.history.replaceState({ depth }, '', toUrl(path));
    else window.history.pushState({ depth: depth + 1 }, '', toUrl(path));
    setRoute(parseHash());
    window.scrollTo(0, 0);
  }, []);

  const goBack = useCallback(() => {
    if (window.history.state?.depth > 0) {
      window.history.back();
      return;
    }
    const { screen, param } = parseHash();
    navigate(param ? screen : 'home', { replace: true });
  }, [navigate]);

  return { ...route, navigate, goBack };
}
