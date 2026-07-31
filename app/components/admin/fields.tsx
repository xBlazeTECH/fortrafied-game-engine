'use client';

import { useEffect, useState } from 'react';

/* ===== Immutable path helpers ============================================ */

/** Immutably sets a nested value. `setIn(pack, ['game','timing','warnAtSeconds'], 5)` */
export function setIn<T>(target: T, path: (string | number)[], value: unknown): T {
  if (path.length === 0) return value as T;
  const [key, ...rest] = path;

  if (Array.isArray(target)) {
    const copy = [...target];
    const i = Number(key);
    copy[i] = setIn(copy[i], rest, value);
    return copy as unknown as T;
  }

  const obj = (target ?? {}) as Record<string, unknown>;
  return { ...obj, [key]: setIn(obj[key as string], rest, value) } as T;
}

export function getIn(target: unknown, path: (string | number)[]): unknown {
  return path.reduce<unknown>(
    (acc, key) =>
      acc === null || acc === undefined ? undefined : (acc as Record<string, unknown>)[key],
    target,
  );
}

/* ===== Fields ============================================================ */

interface BaseProps {
  label: string;
  hint?: string;
}

export function TextField({
  label,
  hint,
  value,
  onChange,
  multiline,
  placeholder,
  maxLength,
}: BaseProps & {
  value: string;
  onChange(v: string): void;
  multiline?: boolean;
  placeholder?: string;
  maxLength?: number;
}) {
  const over = maxLength !== undefined && value.length > maxLength;
  return (
    <label className="afield">
      <span className="afield-label">
        {label}
        {maxLength !== undefined && (
          <span className={`afield-count${over ? ' is-over' : ''}`}>
            {value.length}/{maxLength}
          </span>
        )}
      </span>
      {multiline ? (
        <textarea
          className="afield-input"
          value={value}
          rows={4}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          className="afield-input"
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {hint && <span className="afield-hint">{hint}</span>}
    </label>
  );
}

export function NumberField({
  label,
  hint,
  value,
  onChange,
  min,
  max,
  step = 1,
  suffix,
}: BaseProps & {
  value: number;
  onChange(v: number): void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
}) {
  // Local text state so a half-typed value ("1." or "") doesn't get coerced
  // to 0 on every keystroke and fight the user.
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);

  return (
    <label className="afield afield-number">
      <span className="afield-label">{label}</span>
      <span className="afield-numwrap">
        <input
          className="afield-input"
          type="number"
          value={text}
          min={min}
          max={max}
          step={step}
          onChange={(e) => {
            setText(e.target.value);
            const n = Number(e.target.value);
            if (e.target.value !== '' && Number.isFinite(n)) onChange(n);
          }}
          onBlur={() => setText(String(value))}
        />
        {suffix && <span className="afield-suffix">{suffix}</span>}
      </span>
      {hint && <span className="afield-hint">{hint}</span>}
    </label>
  );
}

export function ToggleField({
  label,
  hint,
  value,
  onChange,
}: BaseProps & { value: boolean; onChange(v: boolean): void }) {
  return (
    <label className="afield afield-toggle">
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />
      <span className="afield-toggle-text">
        <span className="afield-label">{label}</span>
        {hint && <span className="afield-hint">{hint}</span>}
      </span>
    </label>
  );
}

export function SelectField({
  label,
  hint,
  value,
  options,
  onChange,
}: BaseProps & {
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange(v: string): void;
}) {
  return (
    <label className="afield">
      <span className="afield-label">{label}</span>
      <select className="afield-input" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {hint && <span className="afield-hint">{hint}</span>}
    </label>
  );
}

/** Newline-separated list — far faster to edit at a booth than a row of
 *  add/remove buttons, and it round-trips cleanly to a string array. */
export function ListField({
  label,
  hint,
  value,
  onChange,
  rows = 3,
}: BaseProps & { value: string[]; onChange(v: string[]): void; rows?: number }) {
  const [text, setText] = useState(value.join('\n'));
  useEffect(() => setText(value.join('\n')), [value]);

  return (
    <label className="afield">
      <span className="afield-label">{label}</span>
      <textarea
        className="afield-input"
        rows={rows}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          onChange(
            e.target.value
              .split('\n')
              .map((s) => s.trim())
              .filter(Boolean),
          );
        }}
      />
      <span className="afield-hint">{hint ?? 'One per line.'}</span>
    </label>
  );
}

/** Multi-select over a fixed vocabulary. */
export function ChipsField({
  label,
  hint,
  selected,
  options,
  onChange,
}: BaseProps & {
  selected: string[];
  options: Array<{ id: string; label: string }>;
  onChange(v: string[]): void;
}) {
  if (options.length === 0) {
    return (
      <div className="afield">
        <span className="afield-label">{label}</span>
        <p className="afield-hint">No vocabulary defined for this game yet.</p>
      </div>
    );
  }

  return (
    <div className="afield">
      <span className="afield-label">{label}</span>
      <div className="afield-chips">
        {options.map((o) => {
          const on = selected.includes(o.id);
          return (
            <button
              key={o.id}
              type="button"
              className={`achip${on ? ' is-on' : ''}`}
              aria-pressed={on}
              onClick={() =>
                onChange(on ? selected.filter((s) => s !== o.id) : [...selected, o.id])
              }
            >
              {o.label}
            </button>
          );
        })}
      </div>
      {hint && <span className="afield-hint">{hint}</span>}
    </div>
  );
}

/**
 * The escape hatch. Artifact payloads differ per renderer — an email has a
 * from/subject/body, a diff has left/right/diffs — so building 19 bespoke
 * forms would be a lot of code that still couldn't cover a renderer added
 * next month. Raw JSON with live parse feedback covers every case.
 */
export function JsonField({
  label,
  hint,
  value,
  onChange,
  rows = 14,
}: BaseProps & { value: unknown; onChange(v: unknown): void; rows?: number }) {
  const [text, setText] = useState(() => JSON.stringify(value ?? {}, null, 2));
  const [error, setError] = useState<string | null>(null);

  // Re-sync when the round changes underneath us, but not while the user is
  // mid-edit with a parse error — that would discard their work.
  useEffect(() => {
    if (error) return;
    const next = JSON.stringify(value ?? {}, null, 2);
    setText((cur) => (cur.trim() === next.trim() ? cur : next));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <div className="afield">
      <span className="afield-label">
        {label}
        {error ? (
          <span className="afield-json-bad">invalid JSON</span>
        ) : (
          <span className="afield-json-ok">valid</span>
        )}
      </span>
      <textarea
        className={`afield-input afield-json mono${error ? ' is-bad' : ''}`}
        rows={rows}
        spellCheck={false}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          try {
            const parsed = JSON.parse(e.target.value);
            setError(null);
            onChange(parsed);
          } catch (err) {
            setError(err instanceof Error ? err.message : 'parse error');
          }
        }}
      />
      {error ? (
        <span className="afield-hint afield-hint-bad">{error}</span>
      ) : (
        hint && <span className="afield-hint">{hint}</span>
      )}
    </div>
  );
}

export function FieldRow({ children }: { children: React.ReactNode }) {
  return <div className="afield-row">{children}</div>;
}

export function Fieldset({ legend, children }: { legend: string; children: React.ReactNode }) {
  return (
    <fieldset className="afieldset">
      <legend className="afieldset-legend">{legend}</legend>
      {children}
    </fieldset>
  );
}
