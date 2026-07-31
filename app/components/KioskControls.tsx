'use client';

import { useEffect, useState } from 'react';
import { usePacks } from './PackProvider';

/**
 * Booth kiosk affordances. MVP.md M8.7.
 *
 * Deliberately minimal: a fullscreen toggle and a suppressed context menu.
 * True kiosk lockdown (no way out without a staff PIN) is E8.1 — this is the
 * version that helps a rep at a table without trapping an attendee.
 *
 * The right-click suppression skips inputs so staff can still paste, and
 * skips artifact bodies so a practitioner can select and read header text.
 */
export default function KioskControls() {
  const { settings } = usePacks();
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    if (!settings.kioskMode) return;

    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);

    const onContextMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, .artifact')) return;
      e.preventDefault();
    };
    document.addEventListener('contextmenu', onContextMenu);

    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('contextmenu', onContextMenu);
    };
  }, [settings.kioskMode]);

  async function toggle() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      // Denied by the browser or unsupported. Not worth surfacing at a booth.
    }
  }

  if (!settings.kioskMode) return null;

  return (
    <button
      className="kiosk-toggle"
      onClick={toggle}
      aria-label={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
      title={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
    >
      {fullscreen ? '⤡' : '⤢'}
    </button>
  );
}
