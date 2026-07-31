/**
 * Hash routing.
 *
 * The Next.js file router resolves paths against a server. Opening
 * out/index.html from a folder has no server, so `/leaderboard` is a dead
 * link. Hash routes are resolved entirely in the document, which is why this
 * app has exactly one Next.js route and does its own routing. SPEC.md §7.
 */

export type Route =
  | { name: 'hub' }
  | { name: 'play'; gameId: string }
  | { name: 'summary' }
  | { name: 'leaderboard' }
  | { name: 'admin'; tab?: string }
  | { name: 'gallery' };

export const HUB: Route = { name: 'hub' };

/** Parses a location hash into a Route. Unknown hashes fall back to the hub. */
export function parseHash(hash: string): Route {
  const path = hash.replace(/^#\/?/, '').replace(/\/+$/, '');
  if (!path) return HUB;

  const [head, ...rest] = path.split('/');

  switch (head) {
    case 'play': {
      const gameId = rest[0] ? decodeURIComponent(rest[0]) : '';
      return gameId ? { name: 'play', gameId } : HUB;
    }
    case 'summary':
      return { name: 'summary' };
    case 'leaderboard':
      return { name: 'leaderboard' };
    // #/studio and #/staff are the names SPEC §10 and §11.3 used before the
    // two screens were merged into one tabbed page. Kept as aliases so older
    // notes and printed booth cards still work.
    case 'gallery':
      return { name: 'gallery' };
    case 'admin':
    case 'studio':
    case 'staff': {
      const tab = rest[0] ? decodeURIComponent(rest[0]) : undefined;
      if (head === 'studio') return { name: 'admin', tab: 'content' };
      if (head === 'staff') return { name: 'admin', tab: 'ops' };
      return { name: 'admin', tab };
    }
    default:
      return HUB;
  }
}

export function routeToHash(route: Route): string {
  switch (route.name) {
    case 'hub':
      return '#/';
    case 'play':
      return `#/play/${encodeURIComponent(route.gameId)}`;
    case 'admin':
      return route.tab ? `#/admin/${route.tab}` : '#/admin';
    default:
      return `#/${route.name}`;
  }
}

export function navigate(route: Route): void {
  if (typeof window === 'undefined') return;
  const next = routeToHash(route);
  if (window.location.hash !== next) window.location.hash = next;
}

/** Replaces the current entry instead of pushing — used for redirects. */
export function redirect(route: Route): void {
  if (typeof window === 'undefined') return;
  const url = `${window.location.pathname}${window.location.search}${routeToHash(route)}`;
  window.history.replaceState(null, '', url);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}
