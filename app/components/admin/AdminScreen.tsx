'use client';

import { useEffect, useState } from 'react';
import { navigate } from '@/lib/router';
import { usePacks } from '../PackProvider';
import ContentTab from './ContentTab';
import DiagnosticsTab from './DiagnosticsTab';
import OpsTab from './OpsTab';
import SettingsTab from './SettingsTab';

const TABS = [
  { id: 'ops', label: 'Ops', hint: 'Scores, exports, purge' },
  { id: 'content', label: 'Content', hint: 'Edit games and rounds' },
  { id: 'settings', label: 'Settings', hint: 'Machine behaviour' },
  { id: 'diagnostics', label: 'Diagnostics', hint: 'What loaded, from where' },
] as const;

type TabId = (typeof TABS)[number]['id'];

/**
 * Unlisted admin page at #/admin (aliases: #/studio, #/staff).
 *
 * There is deliberately NO authentication. A PIN in a static bundle is
 * readable by anyone who opens devtools, so pretending otherwise would be
 * worse than being plain about it. What limits the blast radius instead:
 * every edit is stored in this browser only, so a visitor who finds the URL
 * changes their own copy and nobody else's.
 *
 * The one genuinely sensitive control is the captured-leads export, which
 * only has data on a booth machine. Keep that machine attended.
 */
export default function AdminScreen({ tab }: { tab?: string }) {
  const { isModified, revertAll, loading } = usePacks();
  const routeTab: TabId = TABS.some((t) => t.id === tab) ? (tab as TabId) : 'ops';
  const [active, setActive] = useState<TabId>(routeTab);

  // The component doesn't remount when only the hash changes, so the route
  // has to be pushed into state — otherwise #/studio and #/staff (and any
  // deep link to a tab) show whichever tab was last clicked.
  useEffect(() => {
    setActive(routeTab);
  }, [routeTab]);

  function select(next: TabId) {
    setActive(next);
    // replaceState rather than navigate: tab changes shouldn't fill the back
    // button with history a booth rep has to click through.
    window.history.replaceState(null, '', `#/admin/${next}`);
  }

  return (
    <div className="screen admin">
      <header className="admin-head">
        <div>
          <h1 className="title admin-title">Admin</h1>
          <p className="muted admin-sub">
            Unlisted, not protected — everything here is stored in this browser only.
          </p>
        </div>
        <button className="btn btn-ghost" onClick={() => navigate({ name: 'hub' })}>
          ← Back to games
        </button>
      </header>

      {isModified && (
        <div className="admin-modified">
          <span className="admin-modified-icon" aria-hidden="true">
            ✎
          </span>
          <div className="admin-modified-text">
            <strong>This machine is running edited content.</strong>
            <span className="muted">
              {' '}
              Scores here aren&apos;t comparable with an unmodified booth.
            </span>
          </div>
          <button className="btn btn-ghost admin-modified-revert" onClick={revertAll}>
            Revert all to shipped
          </button>
        </div>
      )}

      <nav className="admin-tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={active === t.id}
            className={`admin-tab${active === t.id ? ' is-on' : ''}`}
            onClick={() => select(t.id)}
          >
            <span className="admin-tab-label">{t.label}</span>
            <span className="admin-tab-hint">{t.hint}</span>
          </button>
        ))}
      </nav>

      <div className="admin-body" role="tabpanel">
        {loading ? (
          <p className="muted">Loading…</p>
        ) : (
          <>
            {active === 'ops' && <OpsTab />}
            {active === 'content' && <ContentTab />}
            {active === 'settings' && <SettingsTab />}
            {active === 'diagnostics' && <DiagnosticsTab />}
          </>
        )}
      </div>
    </div>
  );
}
