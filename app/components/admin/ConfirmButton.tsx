'use client';

import { useEffect, useState } from 'react';

interface Props {
  label: string;
  /** Shown on the second click. Should name what will actually be destroyed —
   *  "Delete 47 scores?" tells a booth rep more than "Are you sure?". */
  confirmLabel: string;
  onConfirm(): void;
  disabled?: boolean;
  danger?: boolean;
}

/**
 * Two-step destructive action. A native confirm() dialog is easy to dismiss by
 * reflex and looks alien in kiosk mode; this makes the consequence part of the
 * button itself and resets after a few seconds if left alone.
 */
export default function ConfirmButton({ label, confirmLabel, onConfirm, disabled, danger }: Props) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), 5000);
    return () => window.clearTimeout(t);
  }, [armed]);

  return (
    <button
      className={`btn admin-danger${armed ? ' is-armed' : ''}${danger ? ' is-severe' : ''}`}
      disabled={disabled}
      onClick={() => (armed ? (setArmed(false), onConfirm()) : setArmed(true))}
    >
      {armed ? confirmLabel : label}
    </button>
  );
}
