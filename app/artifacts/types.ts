import type { ArtifactMetadata, DiffLine } from '@/lib/engine/types';

/**
 * AXIS 2 — what the player is looking at. SPEC.md §8.3.
 *
 * Purely presentational. An artifact renderer knows nothing about answers,
 * scoring, or which game it is being used by, which is why the same
 * EmailView serves both Gone Phishing and Sensitive Situation.
 */
export interface ArtifactProps {
  payload: unknown;
  chrome?: string;
  flavor?: string;
  metadata?: ArtifactMetadata;
  phase: 'playing' | 'bonus' | 'feedback';

  /** Line selection — set by spot-diff rounds only. Renderers that don't
   *  support lines ignore all four of these. */
  selectable?: boolean;
  lines?: DiffLine[];
  selectedLineIds?: string[];
  revealLineIds?: string[];
  benignLineIds?: string[];
  onSelectLine?(lineId: string): void;
}

export type ArtifactComponent = React.ComponentType<ArtifactProps>;
