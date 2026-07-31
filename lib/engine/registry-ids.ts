/**
 * The canonical id lists for both registry axes.
 *
 * Kept in a plain module with no React imports so that the pack validator can
 * run under Node (scripts/validate-packs.mjs) without dragging in the UI.
 * The React registries import these same lists, and a unit test asserts the
 * registries implement every id here — so the two can never drift.
 */

export const INTERACTION_IDS = [
  'verdict',
  'classify',
  'spot-diff',
  'multiple-choice',
] as const;

export const ARTIFACT_RENDERER_IDS = [
  // comms/
  'email',
  'sms',
  'chat',
  'social',
  'qr-prompt',
  'mfa-push',
  'voicemail',
  // docs/
  'doc',
  'sheet',
  'slides',
  'pdf',
  'csv',
  'db-table',
  'record',
  'contract',
  'cad',
  // config/
  'code-pane',
  'table-pane',
  'hash-pane',
] as const;

/**
 * Syntax flavors understood by code-pane. Unknown flavors still render, just
 * without keyword colouring — a new config format is content, not code.
 */
export const CODE_PANE_FLAVORS = [
  'ini',
  'yaml',
  'json',
  'registry',
  'nginx',
  'iam-policy',
  'kubernetes',
  'firewall',
  'plain',
] as const;

export type KnownInteractionId = (typeof INTERACTION_IDS)[number];
export type KnownRendererId = (typeof ARTIFACT_RENDERER_IDS)[number];

export function isKnownInteraction(id: string): boolean {
  return (INTERACTION_IDS as readonly string[]).includes(id);
}

export function isKnownRenderer(id: string): boolean {
  return (ARTIFACT_RENDERER_IDS as readonly string[]).includes(id);
}
