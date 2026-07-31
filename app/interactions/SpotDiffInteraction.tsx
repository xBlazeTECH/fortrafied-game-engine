'use client';

import { resolveArtifact } from '../artifacts/registry';
import type { DiffMarker, DiffPayload } from '@/lib/engine/types';
import type { InteractionProps } from './types';

interface Props extends InteractionProps {
  /** 'sequential' is Expert: the baseline is reviewed, then replaced. */
  presentation?: 'side-by-side' | 'sequential';
  baselineRevealed?: boolean;
  onRevealBaseline?(): void;
}

/**
 * Drift Happens.
 *
 * This interaction owns its artifact rendering — unlike verdict and classify,
 * the artifact *is* the answer surface. RoundStage checks `ownsArtifact` on
 * the registry entry and does not render the artifact separately.
 *
 * Tapping a line submits immediately. There is deliberately no confirm step:
 * a confirm button would reveal that more than one line is expected, which is
 * information the player has not earned.
 */
export default function SpotDiffInteraction({
  round,
  phase,
  submitted,
  disabled,
  onSubmit,
  presentation = 'side-by-side',
  baselineRevealed = true,
  onRevealBaseline,
}: Props) {
  const payload = round.artifact.payload as DiffPayload;
  const Pane = resolveArtifact(round.artifact.renderer);
  const revealing = phase === 'feedback';

  const diffs: DiffMarker[] = payload.diffs ?? [];
  const riskyIds = revealing ? diffs.filter((d) => d.risky).map((d) => d.lineId) : [];
  const benignIds = revealing ? diffs.filter((d) => !d.risky).map((d) => d.lineId) : [];

  const selectedIds = typeof submitted === 'string' ? [submitted] : [];

  const paneProps = {
    payload,
    chrome: round.artifact.chrome,
    flavor: round.artifact.flavor,
    phase,
    revealLineIds: riskyIds,
    benignLineIds: benignIds,
    selectedLineIds: selectedIds,
  };

  const expert = presentation === 'sequential';

  // Expert, before the reveal: baseline only, untimed. The clock starts when
  // the current config appears (SPEC §17.3).
  if (expert && !baselineRevealed) {
    return (
      <div className="diff-stage diff-expert">
        <div className="diff-pane-wrap">
          <div className="diff-pane-label">
            {payload.leftLabel ?? 'Known good'} <span className="diff-badge">baseline</span>
          </div>
          <Pane {...paneProps} lines={payload.left} selectable={false} />
        </div>

        <div className="diff-expert-cta">
          <p className="muted">
            Study the baseline. The clock starts when you continue — take your time here.
          </p>
          <button className="btn btn-primary btn-lg" onClick={onRevealBaseline} autoFocus>
            Show current config →
          </button>
        </div>
      </div>
    );
  }

  // Expert, after the reveal: current config only, from memory.
  if (expert) {
    return (
      <div className="diff-stage diff-expert">
        <div className="diff-pane-wrap">
          <div className="diff-pane-label">
            {payload.rightLabel ?? 'Current'} <span className="diff-badge is-live">live</span>
          </div>
          <Pane
            {...paneProps}
            lines={payload.right}
            selectable={!disabled && !revealing}
            onSelectLine={onSubmit}
          />
        </div>
        {revealing && <DiffExplainer diffs={diffs} payload={payload} />}
      </div>
    );
  }

  // Normal: side by side.
  return (
    <div className="diff-stage">
      <div className="diff-panes">
        <div className="diff-pane-wrap">
          <div className="diff-pane-label">{payload.leftLabel ?? 'Known good'}</div>
          <Pane {...paneProps} lines={payload.left} selectable={false} />
        </div>

        <div className="diff-pane-wrap">
          <div className="diff-pane-label">
            {payload.rightLabel ?? 'Current'} <span className="diff-badge is-live">live</span>
          </div>
          <Pane
            {...paneProps}
            lines={payload.right}
            selectable={!disabled && !revealing}
            onSelectLine={onSubmit}
          />
        </div>
      </div>

      {!revealing && (
        <p className="diff-hint muted">
          Tap the line in <strong>Current</strong> that introduces risk.
        </p>
      )}

      {revealing && <DiffExplainer diffs={diffs} payload={payload} />}
    </div>
  );
}

/** Post-answer breakdown: what changed, and which change actually mattered. */
function DiffExplainer({ diffs, payload }: { diffs: DiffMarker[]; payload: DiffPayload }) {
  const lineText = (id: string) =>
    [...(payload.left ?? []), ...(payload.right ?? [])].find((l) => l.id === id)?.text ?? id;

  return (
    <div className="diff-explainer">
      <h4 className="diff-explainer-title">
        {diffs.length} change{diffs.length === 1 ? '' : 's'} detected
      </h4>
      <ul className="diff-explainer-list">
        {diffs.map((d) => (
          <li key={d.lineId} className={d.risky ? 'is-risky' : 'is-benign'}>
            <span className="diff-explainer-mark" aria-hidden="true">
              {d.risky ? '⚠' : '○'}
            </span>
            <span className="diff-explainer-body">
              <code className="mono">{lineText(d.lineId)}</code>
              <span className="diff-explainer-why">{d.why}</span>
            </span>
            {d.severity && <span className={`sev sev-${d.severity}`}>{d.severity}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
