'use client';

interface Props {
  hotkey: string;
  onResume(): void;
  onQuit(): void;
}

/**
 * E2.7. Shown while a session is paused.
 *
 * Deliberately opaque: a rep pauses to talk to someone, and leaving the round
 * legible would let a player keep reading the artifact for free.
 */
export default function PauseOverlay({ hotkey, onResume, onQuit }: Props) {
  return (
    <div className="pause-overlay" role="dialog" aria-modal="true" aria-label="Paused">
      <div className="pause-card">
        <span className="pause-icon" aria-hidden="true">
          ⏸
        </span>
        <h2 className="title pause-title">Paused</h2>
        <p className="muted">
          The clock is stopped and the round is hidden. Nothing is lost.
        </p>
        <div className="pause-actions">
          <button className="btn btn-ghost" onClick={onQuit}>
            Quit to menu
          </button>
          <button className="btn btn-primary btn-lg" onClick={onResume} autoFocus>
            Resume
          </button>
        </div>
        <p className="pause-hint muted">
          Press <kbd className="kbd">{hotkey.toUpperCase()}</kbd> to resume
        </p>
      </div>
    </div>
  );
}
