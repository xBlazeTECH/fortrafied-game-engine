import type { GameDef, Round } from '@/lib/engine/types';

/**
 * AXIS 1 — how the player answers. SPEC.md §8.3.
 *
 * Components here render controls and emit a response. They do NOT grade:
 * grading lives in lib/engine/grading.ts so the session reducer can call it
 * without pulling React into a unit test.
 */
export interface InteractionProps {
  round: Round;
  game: GameDef;
  phase: 'playing' | 'bonus' | 'feedback';
  /** The response already submitted, or undefined while still playing. */
  submitted: unknown;
  disabled: boolean;
  onSubmit(response: unknown): void;
}

export type InteractionComponent = React.ComponentType<InteractionProps>;
