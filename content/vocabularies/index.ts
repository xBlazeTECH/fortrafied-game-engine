/**
 * Shared vocabularies. E1.9.
 *
 * A pack imports these by id rather than restating them, so "PII" means the
 * same thing — and carries the same description — in every game that
 * classifies data.
 *
 * Import attributes are required here (but not in content/index.ts) because
 * this module is loaded by the Node-side validator as well as the browser
 * build, and Node's ESM loader enforces them.
 */

import dataTypes from './data-types.json' with { type: 'json' };
import classifications from './classifications.json' with { type: 'json' };

export const BUNDLED_VOCABULARIES: unknown[] = [dataTypes, classifications];
