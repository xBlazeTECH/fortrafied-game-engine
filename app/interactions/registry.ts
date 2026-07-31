import { INTERACTION_IDS, type KnownInteractionId } from '@/lib/engine/registry-ids';
import ClassifyInteraction from './ClassifyInteraction';
import MultipleChoiceInteraction from './MultipleChoiceInteraction';
import SpotDiffInteraction from './SpotDiffInteraction';
import VerdictInteraction from './VerdictInteraction';
import type { InteractionComponent } from './types';

export interface InteractionEntry {
  component: InteractionComponent;
  /**
   * True when the interaction renders the artifact itself, because the
   * artifact *is* the answer surface. RoundStage then skips its own artifact
   * render to avoid drawing it twice.
   */
  ownsArtifact: boolean;
}

export const INTERACTIONS: Record<KnownInteractionId, InteractionEntry> = {
  verdict: { component: VerdictInteraction, ownsArtifact: false },
  classify: { component: ClassifyInteraction, ownsArtifact: false },
  'spot-diff': { component: SpotDiffInteraction as InteractionComponent, ownsArtifact: true },
  'multiple-choice': { component: MultipleChoiceInteraction, ownsArtifact: false },
};

export function resolveInteraction(id: string): InteractionEntry | null {
  return INTERACTIONS[id as KnownInteractionId] ?? null;
}

/** Every id the validator accepts must have an implementation here. Asserted
 *  by a unit test so the two lists can never drift. */
export function missingInteractions(): string[] {
  return INTERACTION_IDS.filter((id) => !(id in INTERACTIONS));
}
