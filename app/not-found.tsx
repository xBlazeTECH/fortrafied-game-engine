/**
 * Path-URL rescue for GitHub Pages.
 *
 * This app routes on the hash (SPEC §7) so that it also works from file://,
 * where there is no server to resolve a path. The cost is that a natural URL
 * like /fortrafied-game-engine/staff has nothing to serve it and Pages returns
 * a 404 — even though the app knows exactly what #/staff means.
 *
 * GitHub Pages serves this page for any unmatched path, so it translates the
 * path into the equivalent hash route and redirects. Typing /staff, /admin, or
 * /leaderboard now works, and an unknown path still lands on the hub rather
 * than a dead end.
 *
 * Static export writes this to out/404.html. The script is inline because the
 * 404 page must work without any chunk having loaded.
 */

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

const REDIRECT = `
(function () {
  var base = ${JSON.stringify(BASE_PATH)};
  var path = window.location.pathname;

  if (base && path.indexOf(base) === 0) path = path.slice(base.length);
  path = path.replace(/^\\/+/, '').replace(/\\/+$/, '');

  // Anything already carrying a hash keeps it; otherwise the path becomes one.
  var hash = window.location.hash || (path ? '#/' + path : '#/');
  var target = base + '/' + window.location.search + hash;

  // Guard against a loop if this page is ever served for the root itself.
  if (target !== window.location.pathname + window.location.search + window.location.hash) {
    window.location.replace(target);
  }
})();
`;

export default function NotFound() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: REDIRECT }} />
      <div className="screen screen-center stack">
        <h1 className="title">Taking you back…</h1>
        <p className="subtitle">
          This app routes on the <span className="mono">#</span> part of the address.
        </p>
        <p className="muted">
          If nothing happens, open{' '}
          <span className="mono">
            {BASE_PATH || ''}/#/
          </span>
        </p>
      </div>
    </>
  );
}
