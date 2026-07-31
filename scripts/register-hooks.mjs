import { register } from 'node:module';
import { pathToFileURL } from 'node:url';

/**
 * Node version gate.
 *
 * `npm test` and `npm run validate` execute the engine's TypeScript directly —
 * no build step, no tsx dependency — which needs native type stripping
 * (Node >= 22.18). On an older Node the failure is a bare "exit code 1" from
 * an unrecognised flag or an unknown file extension, which tells you nothing.
 * This says what's actually wrong.
 */
const MIN_MAJOR = 22;
const MIN_MINOR = 18;

const [major, minor] = process.versions.node.split('.').map(Number);

if (major < MIN_MAJOR || (major === MIN_MAJOR && minor < MIN_MINOR)) {
  console.error(
    `\nNode ${process.versions.node} is too old for this toolchain.\n\n` +
      `  Required: Node >= ${MIN_MAJOR}.${MIN_MINOR} (CI uses 24)\n\n` +
      `  Why: the engine's TypeScript is run directly by Node via native type\n` +
      `  stripping, so tests and pack validation need no build step and no\n` +
      `  extra dependency. That feature landed in 22.18.\n\n` +
      `  Fix: upgrade Node, or set node-version in .github/workflows/nextjs.yml\n`,
  );
  process.exit(1);
}

register('./ts-hooks.mjs', pathToFileURL(`${import.meta.dirname}/`));
