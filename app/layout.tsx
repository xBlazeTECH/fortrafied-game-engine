import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Fortrafied Game Engine',
  description: 'Timed cybersecurity mini-games. Runs entirely in your browser.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Booth kiosk: pinch-zoom on a shared touchscreen is an accident, not a feature.
  maximumScale: 1,
  themeColor: '#0a0e17',
};

/**
 * Wrong-build guard.
 *
 * `npm run build` targets GitHub Pages and emits absolute /_next/* paths.
 * Opened from a folder they 404, no JavaScript runs, and the page sits on its
 * pre-render text forever — which looks like a broken app rather than the
 * wrong build. `npm run build:offline` is the one that works from file://.
 *
 * This runs inline, so it executes even when every external chunk has failed,
 * and turns a mystifying dead page into one that names the fix.
 */
const WRONG_BUILD_GUARD = `
(function () {
  if (location.protocol !== 'file:') return;
  document.addEventListener('DOMContentLoaded', function () {
    if (!document.querySelector('script[src^="/_next/"]')) return;
    document.body.innerHTML =
      '<div style="font-family:system-ui,sans-serif;background:#0a0e17;color:#e0e0e0;' +
      'min-height:100vh;display:flex;align-items:center;justify-content:center;padding:32px">' +
      '<div style="max-width:620px">' +
      '<h1 style="color:#ffb74d;font-size:1.6rem;margin-bottom:16px">This build can&rsquo;t run from a folder</h1>' +
      '<p style="line-height:1.6;margin-bottom:16px">You are opening a build made for a web server. ' +
      'Its asset paths start with <code style="color:#4fc3f7">/_next/</code>, which only resolve from a site root, ' +
      'so none of the app&rsquo;s code loaded.</p>' +
      '<p style="line-height:1.6;margin-bottom:8px"><strong>Rebuild for offline use:</strong></p>' +
      '<pre style="background:#111827;border:1px solid #1a2035;border-radius:8px;padding:14px;' +
      'color:#4fc3f7;overflow-x:auto">npm run build:offline</pre>' +
      '<p style="line-height:1.6;color:#9e9e9e;font-size:0.9rem;margin-top:16px">' +
      'Then open <code>out/index.html</code> again. ' +
      'Use <code>npm run build</code> only for deploying to GitHub Pages.</p>' +
      '</div></div>';
  });
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <script dangerouslySetInnerHTML={{ __html: WRONG_BUILD_GUARD }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
