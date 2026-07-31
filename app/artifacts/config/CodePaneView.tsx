'use client';

import { useEffect, useRef, useState } from 'react';
import type { DiffLine } from '@/lib/engine/types';
import type { ArtifactProps } from '../types';

/**
 * Drift Happens — config text as selectable rows.
 *
 * Rows, not raw text. A 14px monospace line is an unhittable touch target on
 * a booth screen; each row is a full-width button with a >=64px hit height
 * (SPEC §17.3). Syntax colouring is done by `flavor` with a small tokeniser
 * rather than a highlighting dependency.
 */
export default function CodePaneView({
  payload,
  flavor,
  selectable,
  lines,
  selectedLineIds = [],
  revealLineIds = [],
  benignLineIds = [],
  onSelectLine,
  phase,
}: ArtifactProps) {
  const rows = lines ?? [];
  const [cursor, setCursor] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  const title = isRecord(payload) && typeof payload.title === 'string' ? payload.title : '';
  const revealing = phase === 'feedback';

  // Keyboard: ↑/↓ move the row cursor, Enter selects. SPEC §17.3.
  useEffect(() => {
    if (!selectable || revealing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        setCursor((c) => {
          const next = e.key === 'ArrowDown' ? c + 1 : c - 1;
          return Math.max(0, Math.min(rows.length - 1, next));
        });
      } else if (e.key === 'Enter' && rows[cursor]) {
        e.preventDefault();
        onSelectLine?.(rows[cursor].id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectable, revealing, rows, cursor, onSelectLine]);

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-idx="${cursor}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [cursor]);

  return (
    <div className={`code-pane flavor-${flavor ?? 'plain'}`}>
      {title && <div className="code-pane-title mono">{title}</div>}

      <div className="code-pane-body" ref={listRef} role={selectable ? 'listbox' : undefined}>
        {rows.map((line, i) => {
          const selected = selectedLineIds.includes(line.id);
          // Driven by the ids the parent passes, not by the phase: during
          // the bonus the answered line must show as found while the round
          // is still live.
          const isRisky = revealLineIds.includes(line.id);
          const isBenign = benignLineIds.includes(line.id);
          // A resolved line is not re-selectable — tapping it again would
          // otherwise score as a false positive for a real change.
          const locked = isRisky || isBenign;

          const classes = [
            'code-line',
            selectable ? 'is-selectable' : '',
            selected ? 'is-selected' : '',
            isRisky ? 'is-risky' : '',
            isBenign ? 'is-benign' : '',
            selectable && !revealing && i === cursor ? 'is-cursor' : '',
          ]
            .filter(Boolean)
            .join(' ');

          const content = (
            <>
              <span className="code-gutter" aria-hidden="true">
                {i + 1}
              </span>
              <span className="code-text mono" style={indent(line)}>
                {tokenize(line.text, flavor)}
              </span>
              {isRisky && <span className="code-flag code-flag-risky">⚠ Risky change</span>}
              {isBenign && <span className="code-flag code-flag-benign">Benign</span>}
            </>
          );

          if (!selectable || revealing || locked) {
            return (
              <div key={line.id} className={classes} data-idx={i}>
                {content}
              </div>
            );
          }

          return (
            <button
              key={line.id}
              className={classes}
              data-idx={i}
              role="option"
              aria-selected={selected}
              onClick={() => onSelectLine?.(line.id)}
              onMouseEnter={() => setCursor(i)}
            >
              {content}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function indent(line: DiffLine): React.CSSProperties | undefined {
  return line.depth ? { paddingLeft: `${line.depth * 20}px` } : undefined;
}

/**
 * Minimal flavor-aware tokeniser. Not a real parser — just enough contrast to
 * make a config scannable. A highlighting library would cost more bytes than
 * the whole engine.
 *
 * Deliberately PURELY SYNTACTIC. An earlier version coloured `allow` and
 * `true` as "dangerous" and `deny` as "safe", which highlighted the risky line
 * in red before the player had looked at it — the tokeniser was answering the
 * question. Directive keywords all get the same colour now, whichever way they
 * point; finding the one that matters is the game.
 */
function tokenize(text: string, flavor?: string): React.ReactNode {
  const trimmed = text.trimStart();

  if (trimmed.startsWith('#') || trimmed.startsWith('//') || trimmed.startsWith(';')) {
    return <span className="tok-comment">{text}</span>;
  }

  const matches: Array<{ start: number; end: number; cls: string; text: string }> = [];

  const push = (re: RegExp, cls: string) => {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      matches.push({ start: m.index, end: m.index + m[0].length, cls, text: m[0] });
    }
  };

  // Directives — both permissive and restrictive, same colour.
  push(/\b(allow|permit|deny|drop|reject|log|set|grant|revoke)\b/g, 'tok-keyword');
  // Literals.
  push(/\b(true|false|none|null|enabled|disabled)\b/g, 'tok-literal');
  // Addresses, ports, numbers, versions.
  push(/\b\d{1,3}(\.\d{1,3}){3}(\/\d{1,2})?\b|\b\d+(\.\d+)*\b/g, 'tok-number');
  // Quoted strings.
  push(/"[^"]*"/g, 'tok-string');

  // Per-flavor key detection. Each config format announces its keys
  // differently; everything else falls back to the generic key: value shape.
  switch (flavor) {
    case 'json':
    case 'iam-policy': {
      // JSON keys are quoted and followed by a colon.
      const re = /"([^"]+)"\s*:/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(text)) !== null) {
        matches.push({ start: m.index, end: m.index + m[1].length + 2, cls: 'tok-key', text: m[0].slice(0, m[1].length + 2) });
      }
      break;
    }
    case 'registry': {
      // [HKEY_...] hive paths, then ValueName = data.
      const hive = /^\s*\[.+\]\s*$/.exec(text);
      if (hive) {
        matches.push({ start: 0, end: text.length, cls: 'tok-hive', text });
      } else {
        const kv = /^(\s*)("?[\w\\ ]+"?)(\s*=)/.exec(text);
        if (kv) matches.push({ start: kv[1].length, end: kv[1].length + kv[2].length, cls: 'tok-key', text: kv[2] });
      }
      break;
    }
    case 'nginx': {
      // Directive is the first word on the line; blocks end in {.
      const dir = /^(\s*)([a-z_]+)\b/.exec(text);
      if (dir) matches.push({ start: dir[1].length, end: dir[1].length + dir[2].length, cls: 'tok-key', text: dir[2] });
      break;
    }
    case 'kubernetes':
    case 'yaml':
    case 'ini':
    default: {
      const kv = /^(\s*-?\s*)([\w.\-\\[\]"]+)(\s*[:=]\s*)/.exec(text);
      if (kv) matches.push({ start: kv[1].length, end: kv[1].length + kv[2].length, cls: 'tok-key', text: kv[2] });
      break;
    }
  }

  // Earliest wins; overlaps are dropped rather than nested.
  matches.sort((a, b) => a.start - b.start || b.end - a.end);

  const parts: React.ReactNode[] = [];
  let last = 0;
  for (const m of matches) {
    if (m.start < last) continue;
    if (m.start > last) parts.push(text.slice(last, m.start));
    parts.push(
      <span key={`${m.start}-${m.cls}`} className={m.cls}>
        {m.text}
      </span>,
    );
    last = m.end;
  }
  if (last < text.length) parts.push(text.slice(last));

  return parts.length > 0 ? parts : text;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}
