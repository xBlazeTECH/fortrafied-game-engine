'use client';

import { INTERACTION_IDS, ARTIFACT_RENDERER_IDS } from '@/lib/engine/registry-ids';
import { bonusVocabulary } from '@/lib/engine/grading';
import type { DiffPayload, GameDef, Round } from '@/lib/engine/types';
import LabelsEditor from './LabelsEditor';
import {
  ChipsField,
  Fieldset,
  FieldRow,
  JsonField,
  ListField,
  NumberField,
  SelectField,
  TextField,
  setIn,
} from './fields';

interface Props {
  round: Round;
  game: GameDef;
  onChange(next: Round): void;
}

export default function RoundEditor({ round, game, onChange }: Props) {
  const set = (path: (string | number)[], value: unknown) => onChange(setIn(round, path, value));

  const vocab = bonusVocabulary(game).map((v) => ({ id: v.id, label: v.label }));

  return (
    <div className="admin-stack">
      <Fieldset legend="Identity">
        <FieldRow>
          <TextField label="Round id" value={round.id} onChange={(v) => set(['id'], v)} />
          <SelectField
            label="Difficulty"
            value={round.difficulty}
            options={[
              { value: 'easy', label: 'Easy' },
              { value: 'medium', label: 'Medium' },
              { value: 'hard', label: 'Hard' },
            ]}
            onChange={(v) => set(['difficulty'], v)}
          />
        </FieldRow>
        <FieldRow>
          <SelectField
            label="Interaction"
            hint="How the player answers. Changing this usually means rewriting the answer below."
            value={round.interaction}
            options={INTERACTION_IDS.map((id) => ({ value: id, label: id }))}
            onChange={(v) => set(['interaction'], v)}
          />
          <TextField
            label="Tags"
            hint="Comma separated, for filtering and authoring only."
            value={(round.tags ?? []).join(', ')}
            onChange={(v) =>
              set(
                ['tags'],
                v
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean),
              )
            }
          />
        </FieldRow>
      </Fieldset>

      <Fieldset legend="Prompt">
        <TextField
          label="Instruction"
          hint="Always on screen. Keep it short — it is read at a glance."
          maxLength={70}
          value={round.prompt.instruction}
          onChange={(v) => set(['prompt', 'instruction'], v)}
        />
        <FieldRow>
          <TextField
            label="Subject line (optional)"
            value={round.prompt.subject ?? ''}
            onChange={(v) => set(['prompt', 'subject'], v || undefined)}
          />
          <TextField
            label="Bonus instruction (optional)"
            value={round.prompt.bonusInstruction ?? ''}
            onChange={(v) => set(['prompt', 'bonusInstruction'], v || undefined)}
          />
        </FieldRow>
      </Fieldset>

      <Fieldset legend="Artifact">
        <FieldRow>
          <SelectField
            label="Renderer"
            value={round.artifact.renderer}
            options={ARTIFACT_RENDERER_IDS.map((id) => ({ value: id, label: id }))}
            onChange={(v) => set(['artifact', 'renderer'], v)}
          />
          <TextField
            label="Chrome (optional)"
            hint="microsoft · google · ios …"
            value={round.artifact.chrome ?? ''}
            onChange={(v) => set(['artifact', 'chrome'], v || undefined)}
          />
          <TextField
            label="Flavor (optional)"
            hint="yaml · firewall · iam-policy …"
            value={round.artifact.flavor ?? ''}
            onChange={(v) => set(['artifact', 'flavor'], v || undefined)}
          />
        </FieldRow>

        <JsonField
          label="Payload"
          hint="Shape depends on the renderer. See an existing round of the same type for the fields it expects."
          value={round.artifact.payload}
          onChange={(v) => set(['artifact', 'payload'], v)}
        />

        <Fieldset legend="Sensitivity labels">
          <LabelsEditor
            labels={round.artifact.metadata?.labels ?? []}
            onChange={(labels) => {
              const meta = { ...(round.artifact.metadata ?? {}), labels };
              if (!labels) delete (meta as Record<string, unknown>).labels;
              set(['artifact', 'metadata'], Object.keys(meta).length ? meta : undefined);
            }}
          />
        </Fieldset>

        <JsonField
          label="Other metadata (optional)"
          hint="Headers, docprops, markings. Labels are edited above; anything here is added to them."
          rows={8}
          value={omitLabels(round.artifact.metadata)}
          onChange={(v) => {
            const next = { ...(v as object), ...(round.artifact.metadata?.labels ? { labels: round.artifact.metadata.labels } : {}) };
            set(['artifact', 'metadata'], Object.keys(next).length ? next : undefined);
          }}
        />
      </Fieldset>

      <Fieldset legend="Answer">
        <PrimaryAnswerEditor round={round} game={game} onChange={onChange} />

        {vocab.length > 0 && (
          <>
            <ChipsField
              label={`Correct ${game.bonus.kind} (bonus answer)`}
              hint="Leave empty when there is nothing to find — the bonus phase then skips for this round, which is a supported case."
              selected={round.answer.bonus ?? []}
              options={vocab}
              onChange={(v) => set(['answer', 'bonus'], v)}
            />
            <ChipsField
              label="Chips offered to the player"
              hint="Must include the correct terms plus distractors. Without distractors, selecting everything wins."
              selected={round.bonusOptions ?? []}
              options={vocab}
              onChange={(v) => set(['bonusOptions'], v.length ? v : undefined)}
            />
          </>
        )}
      </Fieldset>

      <Fieldset legend="Explanation">
        <TextField
          label="Headline"
          maxLength={80}
          value={round.explanation.headline}
          onChange={(v) => set(['explanation', 'headline'], v)}
        />
        <TextField
          label="Detail"
          multiline
          hint="One to three sentences. This is the teaching moment."
          value={round.explanation.detail}
          onChange={(v) => set(['explanation', 'detail'], v)}
        />
        <ListField
          label="Indicator bullets"
          rows={5}
          value={round.explanation.indicators ?? []}
          onChange={(v) => set(['explanation', 'indicators'], v.length ? v : undefined)}
        />
      </Fieldset>

      <Fieldset legend="Overrides (optional)">
        <FieldRow>
          <NumberField
            label="Points override"
            suffix="pts"
            value={round.points ?? 0}
            min={0}
            onChange={(v) => set(['points'], v > 0 ? v : undefined)}
          />
          <NumberField
            label="Time limit override"
            suffix="sec"
            value={round.timeLimitSeconds ?? 0}
            min={0}
            onChange={(v) => set(['timeLimitSeconds'], v > 0 ? v : undefined)}
          />
        </FieldRow>
      </Fieldset>
    </div>
  );
}

/** The JSON field edits everything except labels, which have their own UI. */
function omitLabels(metadata: Round['artifact']['metadata']): Record<string, unknown> {
  if (!metadata) return {};
  const { labels, ...rest } = metadata;
  void labels;
  return rest;
}

/**
 * The primary answer is shaped by the interaction, so each gets a control
 * that can only express a valid answer — a dropdown of real classification
 * ids beats a text box you can typo into an unwinnable round.
 */
function PrimaryAnswerEditor({ round, game, onChange }: Props) {
  const set = (path: (string | number)[], value: unknown) => onChange(setIn(round, path, value));

  switch (round.interaction) {
    case 'verdict':
      return (
        <SelectField
          label="Correct verdict"
          value={String(round.answer.primary ?? 'suspicious')}
          options={[
            { value: 'legitimate', label: 'Legitimate' },
            { value: 'suspicious', label: 'Suspicious' },
          ]}
          onChange={(v) => set(['answer', 'primary'], v)}
        />
      );

    case 'classify': {
      const levels = [...(game.vocabulary.classifications ?? [])].sort((a, b) => a.rank - b.rank);
      return (
        <SelectField
          label="Correct classification"
          hint="Under-classifying scores zero; over-classifying earns partial credit."
          value={String(round.answer.primary ?? levels[0]?.id ?? '')}
          options={levels.map((l) => ({ value: l.id, label: `${l.label} (rank ${l.rank})` }))}
          onChange={(v) => set(['answer', 'primary'], v)}
        />
      );
    }

    case 'spot-diff': {
      const payload = round.artifact.payload as DiffPayload | undefined;
      const risky = (payload?.diffs ?? []).filter((d) => d.risky).map((d) => d.lineId);
      const selected = ((round.answer.primary as { lineIds?: string[] })?.lineIds ?? []) as string[];
      const allLines = [...(payload?.left ?? []), ...(payload?.right ?? [])];

      return (
        <>
          <ChipsField
            label="Risky line(s) — the correct answer"
            hint="Only lines marked risky in the payload's diffs can be chosen."
            selected={selected}
            options={allLines
              .filter((l) => risky.includes(l.id))
              .map((l) => ({ id: l.id, label: `${l.id}  ${l.text.slice(0, 40)}` }))}
            onChange={(v) => set(['answer', 'primary'], { lineIds: v })}
          />
          {risky.length === 0 && (
            <p className="afield-hint afield-hint-bad">
              No diff in the payload is marked <code>risky: true</code>, so this round has no
              possible answer. Fix the payload above first.
            </p>
          )}
        </>
      );
    }

    case 'multiple-choice': {
      const options = ((round.artifact.payload as { options?: string[] })?.options ?? []) as string[];
      return (
        <SelectField
          label="Correct option"
          hint="Options live in the artifact payload above."
          value={String(round.answer.primary ?? 0)}
          options={options.map((o, i) => ({ value: String(i), label: `${i + 1}. ${o}` }))}
          onChange={(v) => set(['answer', 'primary'], Number(v))}
        />
      );
    }

    default:
      return (
        <JsonField
          label="Answer (raw)"
          rows={4}
          value={round.answer.primary}
          onChange={(v) => set(['answer', 'primary'], v)}
        />
      );
  }
}
