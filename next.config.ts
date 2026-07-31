import type { NextConfig } from 'next';

/**
 * Two deployment targets, one build system:
 *
 *   1. GitHub Pages  — served over HTTP from a project subpath, e.g.
 *      https://<org>.github.io/fortrafied-game-engine/. PAGES_BASE_PATH is
 *      supplied by the Actions workflow from configure-pages' base_path
 *      output. Content packs are fetched at runtime.
 *
 *   2. Booth laptop  — opened by double-clicking out/index.html (file://).
 *      Requires relative asset paths, which is what OFFLINE_BUILD=1 turns on.
 *      Content packs fall back to the build-time bundled set.
 *
 * See SPEC.md §9 for the loader that makes both work from one codebase.
 */
const offline = process.env.OFFLINE_BUILD === '1';

/**
 * Next rejects a basePath of '/' and any trailing slash, and configure-pages
 * emits '/' for a user/org page. Normalise to undefined in those cases rather
 * than failing the build on a value we didn't choose.
 */
function normalizeBasePath(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed || trimmed === '') return undefined;
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

const basePath = offline ? undefined : normalizeBasePath(process.env.PAGES_BASE_PATH);

const nextConfig: NextConfig = {
  output: 'export',
  basePath,
  // Relative asset prefix is what lets _next/* resolve from a local folder.
  assetPrefix: offline ? './' : undefined,
  images: { unoptimized: true },
  // Trailing slashes would rewrite index.html -> index.html/ on file://.
  trailingSlash: false,
  env: {
    // Exposed to the client so the runtime pack loader can build an absolute
    // URL. Relying on relative resolution would break on a subpath URL served
    // without a trailing slash. Empty for the offline build, where relative
    // is exactly what we want.
    NEXT_PUBLIC_BASE_PATH: basePath ?? '',
  },
};

export default nextConfig;
