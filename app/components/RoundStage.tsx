'use client';

import { resolveArtifact } from '../artifacts/registry';
import { resolveInteraction } from '../interactions/registry';
import MetadataPanel from './MetadataPanel';
import type { GameDef, Round } from '@/lib/engine/types';
import type { Presentation } from '@/lib/engine/session';

interface Props {
  round: Round;
  game: GameDef;
  phase: 'playing' | 'bonus' | 'feedback';
  submitted: unknown;
  disabled: boolean;
  presentation: Presentation;
  baselineRevealed: boolean;
  bonusSelection: string[];
  onSubmit(response: unknown): void;
  onRevealBaseline(): void;
  onToggleBonusLine(lineId: string): void;
}

/**
 * Joins the two registry axes: an artifact to look at, an interaction to
 * answer with.
 *
 * Some interactions own their artifact (spot-diff, where the config panes
 * *are* the answer surface). The registry says which, so this component
 * doesn't need to special-case any particular game.
 */
export default function RoundStage({
  round,
  game,
  phase,
  submitted,
  disabled,
  presentation,
  baselineRevealed,
  bonusSelection,
  onSubmit,
  onRevealBaseline,
  onToggleBonusLine,
}: Props) {
  const interaction = resolveInteraction(round.interaction);

  if (!interaction) {
    // Validation rejects unknown interactions at load, so this is unreachable
    // via a validated pack — but a sideloaded pack in the Studio could hit it.
    return (
      <div className="round-stage">
        <p className="round-error">
          This round uses an unknown interaction (<code>{round.interaction}</code>) and cannot be
          played.
        </p>
      </div>
    );
  }

  const Interaction = interaction.component;
  const Artifact = resolveArtifact(round.artifact.renderer);

  const interactionProps = {
    round,
    game,
    phase,
    submitted,
    disabled,
    onSubmit,
    ...(interaction.ownsArtifact
      ? { presentation, baselineRevealed, onRevealBaseline, bonusSelection, onToggleBonusLine }
      : {}),
  };

  return (
    <div className="round-stage">
      <div className="round-prompt">
        <h2 className="prompt">{round.prompt.instruction}</h2>
        {round.prompt.subject && <p className="round-subject muted">{round.prompt.subject}</p>}
      </div>

      {!interaction.ownsArtifact && (
        <div className="round-artifact">
          <Artifact
            payload={round.artifact.payload}
            chrome={round.artifact.chrome}
            flavor={round.artifact.flavor}
            metadata={round.artifact.metadata}
            phase={phase}
          />
          <MetadataPanel
            metadata={round.artifact.metadata}
            phase={phase}
            label={metadataLabel(round.artifact.renderer)}
          />
        </div>
      )}

      <div className="round-interaction">
        <Interaction {...interactionProps} />
      </div>
    </div>
  );
}

/** Naming the drawer after the artifact makes it feel native rather than
 *  like a generic debug panel. */
function metadataLabel(renderer: string): string {
  switch (renderer) {
    case 'email':
      return 'Message headers';
    case 'doc':
    case 'sheet':
      return 'File properties';
    default:
      return 'Properties';
  }
}
