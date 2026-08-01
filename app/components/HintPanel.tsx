'use client';

interface Props {
  hint: string;
  used: boolean;
  visible: boolean;
  penalty: number;
  disabled: boolean;
  onReveal(): void;
}

/**
 * E2.5. A hint costs `scoring.penalty.hint`, charged once however many times
 * it is reopened — a player who glances away and looks again should not pay
 * twice for the same information.
 *
 * The cost is stated on the button, before the choice, rather than reported
 * afterwards on the feedback screen.
 */
export default function HintPanel({ hint, used, visible, penalty, disabled, onReveal }: Props) {
  if (visible || used) {
    return (
      <div className="hint-panel is-open" role="note">
        <span className="hint-icon" aria-hidden="true">
          💡
        </span>
        <span className="hint-text">{hint}</span>
        {penalty > 0 && <span className="hint-cost">−{penalty}</span>}
      </div>
    );
  }

  return (
    <button className="hint-panel hint-button" onClick={onReveal} disabled={disabled}>
      <span className="hint-icon" aria-hidden="true">
        💡
      </span>
      <span>Need a hint?</span>
      {penalty > 0 && <span className="hint-cost">costs {penalty} points</span>}
    </button>
  );
}
