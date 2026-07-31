'use client';

import { useEffect, useMemo, useState } from 'react';
import { navigate } from '@/lib/router';
import { validatePack } from '@/lib/engine/schema';
import type { ContentPack, Round } from '@/lib/engine/types';
import { usePacks } from '../PackProvider';
import ConfirmButton from './ConfirmButton';
import GameConfigForm from './GameConfigForm';
import RoundEditor from './RoundEditor';
import { download } from './download';
import { JsonField, setIn } from './fields';

type Section = 'config' | 'rounds' | 'raw';

export default function ContentTab() {
  const { packs, allGames, savePack, revertPack, overrides, reload } = usePacks();

  const [selectedId, setSelectedId] = useState<string>(allGames[0]?.id ?? '');
  const [draft, setDraft] = useState<ContentPack | null>(null);
  const [section, setSection] = useState<Section>('config');
  const [roundIndex, setRoundIndex] = useState(0);
  const [saved, setSaved] = useState<string | null>(null);

  const loaded = packs.find((p) => p.pack.game.id === selectedId) ?? null;

  // Reset the draft whenever the selected pack changes, or when a save/revert
  // reloads the underlying packs.
  useEffect(() => {
    setDraft(loaded ? (structuredClone(loaded.pack) as ContentPack) : null);
    setRoundIndex(0);
    setSaved(null);
  }, [loaded]);

  const validation = useMemo(() => (draft ? validatePack(draft) : null), [draft]);
  const dirty = useMemo(
    () => (draft && loaded ? JSON.stringify(draft) !== JSON.stringify(loaded.pack) : false),
    [draft, loaded],
  );
  const isOverridden = Boolean(overrides[selectedId]);
  const canSave = dirty && validation?.errors.length === 0;

  if (allGames.length === 0) {
    return <p className="muted">No content packs are loaded, so there is nothing to edit.</p>;
  }

  if (!draft) return <p className="muted">Loading pack…</p>;

  const rounds = draft.game.rounds;
  const round: Round | undefined = rounds[roundIndex];

  function updateDraft(path: (string | number)[], value: unknown) {
    setDraft((d) => (d ? setIn(d, path, value) : d));
    setSaved(null);
  }

  function addRound() {
    const template = structuredClone(rounds[roundIndex] ?? rounds[0]) as Round;
    template.id = uniqueId(rounds.map((r) => r.id), draft!.game.id);
    template.explanation = { headline: 'New round', detail: 'Explain the answer here.' };
    const next = [...rounds, template];
    updateDraft(['game', 'rounds'], next);
    setRoundIndex(next.length - 1);
  }

  function deleteRound(i: number) {
    const next = rounds.filter((_, idx) => idx !== i);
    updateDraft(['game', 'rounds'], next);
    // roundCount can't exceed the pool, so pull it down with the deletion.
    if ((draft!.game.rules.roundCount ?? 0) > next.length) {
      updateDraft(['game', 'rules', 'roundCount'], next.length);
    }
    setRoundIndex((cur) => Math.max(0, Math.min(cur, next.length - 1)));
  }

  function moveRound(i: number, delta: number) {
    const target = i + delta;
    if (target < 0 || target >= rounds.length) return;
    const next = [...rounds];
    [next[i], next[target]] = [next[target], next[i]];
    updateDraft(['game', 'rounds'], next);
    setRoundIndex(target);
  }

  function doSave() {
    if (!draft) return;
    const result = savePack(draft);
    setSaved(result.ok ? 'Saved to this browser.' : result.errors.join(' · '));
  }

  return (
    <div className="admin-stack">
      <div className="admin-packbar">
        <div className="filter-group">
          {allGames.map((g) => (
            <button
              key={g.id}
              className={`filter-btn${selectedId === g.id ? ' is-on' : ''}`}
              onClick={() => setSelectedId(g.id)}
            >
              <span aria-hidden="true">{g.icon}</span> {g.title}
              {overrides[g.id] && <span className="admin-dot" title="Locally edited" />}
            </button>
          ))}
        </div>
        <span className="admin-source muted">
          source: <strong>{loaded?.source ?? 'unknown'}</strong> · v{draft.pack.version}
        </span>
      </div>

      <div className="admin-savebar">
        <div className="admin-savebar-status">
          {validation && validation.errors.length > 0 ? (
            <span className="admin-status is-bad">
              ✕ {validation.errors.length} error{validation.errors.length === 1 ? '' : 's'} — cannot
              save
            </span>
          ) : dirty ? (
            <span className="admin-status is-dirty">● Unsaved changes</span>
          ) : isOverridden ? (
            <span className="admin-status is-edited">✎ Running a local edit</span>
          ) : (
            <span className="admin-status muted">Matches the shipped pack</span>
          )}
          {validation && validation.warnings.length > 0 && (
            <span className="admin-status is-warn">⚠ {validation.warnings.length} warning(s)</span>
          )}
          {saved && <span className="admin-status is-ok">{saved}</span>}
        </div>

        <div className="admin-actions">
          <button
            className="btn btn-ghost"
            disabled={!dirty}
            onClick={() => setDraft(structuredClone(loaded!.pack) as ContentPack)}
          >
            Discard changes
          </button>
          <button
            className="btn"
            onClick={() =>
              download(`${draft.pack.id}.json`, JSON.stringify(draft, null, 2) + '\n')
            }
          >
            ⬇ Download JSON
          </button>
          <button className="btn btn-primary" disabled={!canSave} onClick={doSave}>
            Save to this machine
          </button>
        </div>
      </div>

      {validation && (validation.errors.length > 0 || validation.warnings.length > 0) && (
        <div className="admin-validation">
          {validation.errors.map((e, i) => (
            <p key={`e${i}`} className="admin-vline is-bad mono">
              {e}
            </p>
          ))}
          {validation.warnings.map((w, i) => (
            <p key={`w${i}`} className="admin-vline is-warn mono">
              {w}
            </p>
          ))}
        </div>
      )}

      {isOverridden && (
        <div className="admin-inline-note">
          This game is running a local edit. Download the JSON and commit it to make the change
          real for every booth.
          <ConfirmButton
            label="Revert this game"
            confirmLabel="Discard the local edit?"
            onConfirm={() => revertPack(selectedId)}
          />
        </div>
      )}

      <nav className="admin-subtabs">
        {(['config', 'rounds', 'raw'] as Section[]).map((s) => (
          <button
            key={s}
            className={`admin-subtab${section === s ? ' is-on' : ''}`}
            onClick={() => setSection(s)}
          >
            {s === 'config' ? 'Game settings' : s === 'rounds' ? `Rounds (${rounds.length})` : 'Raw JSON'}
          </button>
        ))}
        <button className="btn btn-ghost admin-play" onClick={() => navigate({ name: 'play', gameId: selectedId })}>
          ▶ Play this game
        </button>
      </nav>

      {section === 'config' && (
        <GameConfigForm
          game={draft.game}
          onChange={(g) => {
            setDraft((d) => (d ? { ...d, game: g } : d));
            setSaved(null);
          }}
        />
      )}

      {section === 'rounds' && (
        <div className="admin-rounds">
          <aside className="admin-roundlist">
            {rounds.map((r, i) => (
              <div key={r.id + i} className={`admin-rounditem${i === roundIndex ? ' is-on' : ''}`}>
                <button className="admin-rounditem-main" onClick={() => setRoundIndex(i)}>
                  <span className="admin-rounditem-id mono">{r.id}</span>
                  <span className="admin-rounditem-meta muted">
                    {r.interaction} · {r.difficulty}
                  </span>
                  <span className="admin-rounditem-prompt">{r.prompt.instruction}</span>
                </button>
                <div className="admin-rounditem-tools">
                  <button onClick={() => moveRound(i, -1)} disabled={i === 0} aria-label="Move up">
                    ↑
                  </button>
                  <button
                    onClick={() => moveRound(i, 1)}
                    disabled={i === rounds.length - 1}
                    aria-label="Move down"
                  >
                    ↓
                  </button>
                  <button
                    onClick={() => deleteRound(i)}
                    disabled={rounds.length <= 1}
                    aria-label="Delete round"
                    className="is-danger"
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))}
            <button className="btn btn-ghost admin-addround" onClick={addRound}>
              + Duplicate this round
            </button>
          </aside>

          <div className="admin-roundeditor">
            {round ? (
              <RoundEditor
                round={round}
                game={draft.game}
                onChange={(next) => updateDraft(['game', 'rounds', roundIndex], next)}
              />
            ) : (
              <p className="muted">No round selected.</p>
            )}
          </div>
        </div>
      )}

      {section === 'raw' && (
        <>
          <p className="muted admin-note">
            The whole pack. Paste an authored pack here to replace this one wholesale — it is
            validated on every keystroke and cannot be saved while invalid.
          </p>
          <JsonField
            label="Pack JSON"
            rows={30}
            value={draft}
            onChange={(v) => {
              setDraft(v as ContentPack);
              setSaved(null);
            }}
          />
        </>
      )}

      <div className="admin-actions">
        <button className="btn btn-ghost" onClick={reload}>
          ↻ Reload packs from disk
        </button>
      </div>
    </div>
  );
}

function uniqueId(existing: string[], gameId: string): string {
  const prefix = gameId
    .split('-')
    .map((w) => w[0])
    .join('');
  for (let n = existing.length + 1; n < existing.length + 500; n++) {
    const candidate = `${prefix}-${String(n).padStart(3, '0')}`;
    if (!existing.includes(candidate)) return candidate;
  }
  return `${prefix}-${Date.now()}`;
}
