/**
 * Sensitivity labels. E4.14.
 *
 * A classification label is not just text — it is a specific product's chip,
 * with that product's look, and it leaves a specific trail in the file's
 * properties. A practitioner recognises `MSIP_Label_…_Name` in docprops the
 * way they recognise an Outlook title bar, and a game that gets it right
 * earns credibility a generic "Label: Confidential" never will.
 *
 * So a label is authored once, in one standard shape, and this module derives
 * both the chip and the document properties the real product would have
 * written. Content authors do not restate the same fact twice, and the two
 * views cannot drift apart.
 *
 * The property names below are the real ones. Where a product writes a GUID
 * into the key, a stable fake is generated from the label so the same label
 * always produces the same key.
 */

export interface SensitivityLabel {
  /** Source id — see LABEL_SOURCES. Matched case-insensitively. */
  source: string;
  /** The label itself, e.g. "Confidential". */
  value: string;
  /** Child label under a parent, as Purview and DCS both support. */
  sublabel?: string;
  /** ISO date the label was applied. */
  appliedAt?: string;
  /** 'Manual' | 'Automatic' | 'Recommended' — how it was set. */
  method?: string;
  /** Marks a label that is misleading or contradicted by the content.
   *  Highlighted only in feedback, never while the round is live. */
  suspect?: boolean;
}

export interface LabelSource {
  id: string;
  /** Full product name, shown on the chip's tooltip. */
  name: string;
  /** What fits on the chip. */
  short: string;
  accent: string;
  icon: string;
  /** Blurb for the admin picker. */
  note: string;
  /** The document properties this product actually writes. */
  properties(label: SensitivityLabel): Array<{ label: string; value: string }>;
}

/** Stable pseudo-GUID so one label always yields the same property key. */
function labelGuid(value: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  const hex = (n: number) => (n >>> 0).toString(16).padStart(8, '0');
  const a = hex(h);
  const b = hex(Math.imul(h, 3) >>> 0);
  return `${a}-${b.slice(0, 4)}-4${b.slice(4, 7)}-8${a.slice(0, 3)}-${b}${a.slice(0, 4)}`;
}

const fullValue = (l: SensitivityLabel) => (l.sublabel ? `${l.value} \\ ${l.sublabel}` : l.value);

export const LABEL_SOURCES: LabelSource[] = [
  {
    id: 'dcs',
    name: 'Fortra Data Classification Suite',
    short: 'Fortra DCS',
    accent: '#e8542f',
    icon: '◆',
    note: 'Writes a security label and its XML into the document properties.',
    properties: (l) => [
      { label: 'bjDocumentSecurityLabel', value: fullValue(l) },
      {
        label: 'bjDocumentLabelXML',
        value: `<sisl><element uid="${labelGuid(l.value)}" value="${fullValue(l)}"/></sisl>`,
      },
      ...(l.appliedAt ? [{ label: 'bjDocumentSetDate', value: l.appliedAt }] : []),
    ],
  },
  {
    id: 'purview',
    name: 'Microsoft Purview Information Protection',
    short: 'Purview',
    accent: '#0f6cbd',
    icon: '🛡',
    note: 'Writes MSIP_Label_<guid>_* properties into the file.',
    properties: (l) => {
      const guid = labelGuid(l.value);
      return [
        { label: `MSIP_Label_${guid}_Name`, value: fullValue(l) },
        { label: `MSIP_Label_${guid}_Enabled`, value: 'true' },
        { label: `MSIP_Label_${guid}_Method`, value: l.method ?? 'Standard' },
        ...(l.appliedAt ? [{ label: `MSIP_Label_${guid}_SetDate`, value: l.appliedAt }] : []),
      ];
    },
  },
  {
    id: 'google-drive',
    name: 'Google Drive labels',
    short: 'Drive',
    accent: '#1a73e8',
    icon: '▲',
    note: 'Drive-side metadata — nothing is written into the file itself.',
    // Deliberately none: Drive labels live in Drive, not in the document. A
    // file downloaded out of Drive carries no trace of them, which is exactly
    // the point worth teaching.
    properties: () => [],
  },
  {
    id: 'generic',
    name: 'Generic classification',
    short: 'Label',
    // No product, so no brand colour: this one defers to the theme.
    accent: 'var(--text-muted)',
    icon: '🏷',
    note: 'Any other tool, or a label with no known product behind it.',
    properties: (l) => [{ label: 'Classification', value: fullValue(l) }],
  },
];

const BY_ID = new Map(LABEL_SOURCES.map((s) => [s.id, s]));

/**
 * Resolves a source id to its definition.
 *
 * Matching is case- and space-insensitive, and an unknown source falls back to
 * `generic` carrying its own name — so `"source": "Purview"` from content
 * written before this registry existed still resolves, and `"source": "Titus"`
 * renders sensibly rather than breaking.
 */
export function resolveLabelSource(source: string): LabelSource {
  const key = source.trim().toLowerCase().replace(/[\s_]+/g, '-');
  const found = BY_ID.get(key);
  if (found) return found;

  const generic = BY_ID.get('generic')!;
  if (!source.trim()) return generic;
  return { ...generic, name: source, short: source };
}

/** True when the source names a product this build renders natively. */
export function isKnownLabelSource(source: string): boolean {
  return BY_ID.has(source.trim().toLowerCase().replace(/[\s_]+/g, '-'));
}

/** The document properties a set of labels would have written. */
export function derivedProperties(
  labels: SensitivityLabel[] | undefined,
): Array<{ label: string; value: string; suspect?: boolean }> {
  if (!labels?.length) return [];
  return labels.flatMap((label) =>
    resolveLabelSource(label.source)
      .properties(label)
      .map((p) => ({ ...p, suspect: label.suspect })),
  );
}

/** Normalises loosely-authored label data. */
export function normalizeLabel(raw: unknown): SensitivityLabel | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.value !== 'string' || !r.value.trim()) return null;
  return {
    source: typeof r.source === 'string' ? r.source : 'generic',
    value: r.value,
    sublabel: typeof r.sublabel === 'string' ? r.sublabel : undefined,
    appliedAt: typeof r.appliedAt === 'string' ? r.appliedAt : undefined,
    method: typeof r.method === 'string' ? r.method : undefined,
    suspect: r.suspect === true,
  };
}
