'use client';

import { useEffect, useState } from 'react';
import { HUB, parseHash, type Route } from './router';

/**
 * Subscribes to hashchange and returns the current Route.
 *
 * Starts at HUB on the server and on the first client render so that the
 * static export's HTML matches the first paint; the real hash is adopted in
 * an effect. Without this, a hydration mismatch fires on every deep link.
 */
export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(HUB);

  useEffect(() => {
    const read = () => setRoute(parseHash(window.location.hash));
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);

  return route;
}
