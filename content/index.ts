/**
 * Build-time bundled content packs — the file:// baseline. SPEC.md §9.
 *
 * Adding a pack here bakes it into the offline build and requires a rebuild.
 * Over HTTP, packs listed in public/content/manifest.json are fetched at
 * runtime instead and need no rebuild at all.
 *
 * Keep this list and public/content/manifest.json in sync;
 * scripts/validate-packs.mjs fails the build if they drift apart.
 */

import gonePhishing from './gone-phishing.json';
import sensitiveSituation from './sensitive-situation.json';
import driftHappens from './drift-happens.json';

export const BUNDLED_PACKS: unknown[] = [gonePhishing, sensitiveSituation, driftHappens];
