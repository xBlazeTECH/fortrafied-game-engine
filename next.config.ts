import type { NextConfig } from 'next';

/**
 * Two deployment targets, one build system:
 *
 *   1. GitHub Pages  — served over HTTP. `PAGES_BASE_PATH` is injected by the
 *      Actions pages setup step. Content packs are fetched at runtime.
 *
 *   2. Booth laptop  — opened by double-clicking out/index.html (file://).
 *      Requires relative asset paths, which is what OFFLINE_BUILD=1 turns on.
 *      Content packs fall back to the build-time bundled set.
 *
 * See SPEC.md §9 for the loader that makes both work from one codebase.
 */
const offline = process.env.OFFLINE_BUILD === '1';

const nextConfig: NextConfig = {
  output: 'export',
  basePath: offline ? undefined : process.env.PAGES_BASE_PATH,
  // Relative asset prefix is what lets _next/* resolve from a local folder.
  assetPrefix: offline ? './' : undefined,
  images: { unoptimized: true },
  // Trailing slashes would rewrite index.html -> index.html/ on file://.
  trailingSlash: false,
};

export default nextConfig;
