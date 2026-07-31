'use client';

import { compareVersions } from '@/lib/engine/loader';
import { isPersistenceAvailable } from '@/lib/engine/storage';
import { usePacks } from '../PackProvider';

/**
 * "Why is it doing that?" — the tab a booth rep opens when something looks
 * wrong. Answers the three questions that actually come up: which packs
 * loaded, where from, and did anything fail to load.
 */
export default function DiagnosticsTab() {
  const { packs, problems, runtimeAvailable, overrides } = usePacks();

  const errors = problems.filter((p) => p.errors.length > 0);
  const warnings = problems.filter((p) => p.errors.length === 0 && p.warnings.length > 0);

  return (
    <div className="admin-stack">
      <section className="admin-card">
        <h2 className="admin-h2">Environment</h2>
        <dl className="admin-dl">
          <Row
            k="Content delivery"
            v={
              runtimeAvailable
                ? 'HTTP — packs fetched at runtime, drop-in updates work'
                : 'Offline (file://) — using packs baked into the build'
            }
          />
          <Row
            k="Local storage"
            v={
              isPersistenceAvailable()
                ? 'Available — scores and edits persist'
                : 'Unavailable — nothing will be saved on this machine'
            }
          />
          <Row k="Packs loaded" v={String(packs.length)} />
          <Row k="Locally edited" v={String(Object.keys(overrides).length)} />
        </dl>
      </section>

      <section className="admin-card">
        <h2 className="admin-h2">Loaded packs</h2>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Pack</th>
                <th>Version</th>
                <th>Source</th>
                <th className="num">Rounds</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {packs.map((p) => {
                // An edit made against an older deploy is worth surfacing: the
                // shipped pack has moved on and the local copy is now stale.
                const stale =
                  p.source === 'override' &&
                  p.shippedVersion &&
                  p.basedOnVersion &&
                  compareVersions(p.shippedVersion, p.basedOnVersion) > 0;

                return (
                  <tr key={p.pack.pack.id}>
                    <td className="mono">{p.pack.pack.id}</td>
                    <td className="mono muted">{p.pack.pack.version}</td>
                    <td>
                      <span className={`admin-src admin-src-${p.source}`}>{p.source}</span>
                    </td>
                    <td className="num">{p.pack.game.rounds.length}</td>
                    <td className="muted">
                      {p.source === 'override' && p.editedAt
                        ? `edited ${p.editedAt.slice(0, 16).replace('T', ' ')}`
                        : '—'}
                      {stale && (
                        <span className="admin-stale">
                          {' '}
                          ⚠ shipped pack is now v{p.shippedVersion}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="admin-card">
        <h2 className="admin-h2">
          Load problems{' '}
          <span className="admin-count">
            {errors.length} error{errors.length === 1 ? '' : 's'}
          </span>
        </h2>

        {errors.length === 0 && warnings.length === 0 ? (
          <p className="muted">Everything loaded cleanly.</p>
        ) : (
          <>
            {errors.map((p, i) => (
              <div key={`e${i}`} className="admin-problem is-bad">
                <strong className="mono">{p.origin}</strong>
                {p.errors.map((e, j) => (
                  <p key={j} className="mono admin-vline is-bad">
                    {e}
                  </p>
                ))}
              </div>
            ))}
            {warnings.map((p, i) => (
              <div key={`w${i}`} className="admin-problem is-warn">
                <strong className="mono">{p.origin}</strong>
                {p.warnings.map((w, j) => (
                  <p key={j} className="mono admin-vline is-warn">
                    {w}
                  </p>
                ))}
              </div>
            ))}
          </>
        )}
        <p className="muted admin-note">
          A pack with errors is skipped so the rest still play. A pack with only warnings loads
          normally.
        </p>
      </section>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="admin-dl-row">
      <dt>{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}
