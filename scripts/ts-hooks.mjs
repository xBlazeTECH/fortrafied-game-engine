/**
 * Module resolution hooks so Node can run the engine's TypeScript directly.
 *
 * Node's native type stripping does not do TypeScript-style extensionless
 * resolution, and it knows nothing about the `@/*` path alias. Rather than
 * litter the application code with `.ts` extensions to suit one script, this
 * hook teaches Node the two conventions the app already uses.
 *
 * Used by `npm run validate` and `npm test`. Not part of the browser build.
 */

import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXTENSIONS = ['.ts', '.tsx', '.js', '.mjs'];

export async function resolve(specifier, context, nextResolve) {
  // `@/foo` -> <root>/foo
  if (specifier.startsWith('@/')) {
    const resolved = tryExtensions(path.join(ROOT, specifier.slice(2)));
    if (resolved) return { url: pathToFileURL(resolved).href, shortCircuit: true };
  }

  if (specifier.startsWith('.') && context.parentURL?.startsWith('file:')) {
    const base = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier);
    if (!path.extname(base) || !existsSync(base)) {
      const resolved = tryExtensions(base);
      if (resolved) return { url: pathToFileURL(resolved).href, shortCircuit: true };
    }
  }

  return nextResolve(specifier, context);
}

function tryExtensions(base) {
  if (existsSync(base) && path.extname(base)) return base;
  for (const ext of EXTENSIONS) {
    if (existsSync(base + ext)) return base + ext;
  }
  for (const ext of EXTENSIONS) {
    const indexed = path.join(base, `index${ext}`);
    if (existsSync(indexed)) return indexed;
  }
  return null;
}
