import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  LABEL_SOURCES,
  derivedProperties,
  isKnownLabelSource,
  normalizeLabel,
  resolveLabelSource,
} from './labels';

describe('label source resolution', () => {
  test('resolves the known products', () => {
    for (const id of ['dcs', 'purview', 'google-drive', 'generic']) {
      assert.equal(resolveLabelSource(id).id, id);
    }
  });

  /** Content written before this registry existed used "Purview" with a
   *  capital P. It must keep working. */
  test('matching is case- and space-insensitive', () => {
    assert.equal(resolveLabelSource('Purview').id, 'purview');
    assert.equal(resolveLabelSource('  PURVIEW ').id, 'purview');
    assert.equal(resolveLabelSource('Google Drive').id, 'google-drive');
    assert.equal(resolveLabelSource('google_drive').id, 'google-drive');
  });

  /** A pack naming a product this build doesn't know should still render. */
  test('an unknown product degrades to generic but keeps its own name', () => {
    const src = resolveLabelSource('Titus');
    assert.equal(src.id, 'generic');
    assert.equal(src.short, 'Titus', 'the chip should still say what it is');
  });

  test('an empty source is plain generic', () => {
    assert.equal(resolveLabelSource('').short, 'Label');
  });

  test('isKnownLabelSource only accepts registered products', () => {
    assert.equal(isKnownLabelSource('purview'), true);
    assert.equal(isKnownLabelSource('Titus'), false);
  });

  test('every registered source has display metadata', () => {
    for (const s of LABEL_SOURCES) {
      assert.ok(s.name && s.short && s.icon && s.note, `${s.id} is missing display metadata`);
      // A brand colour is a literal hex; `generic` has no product behind it
      // and defers to the theme token instead.
      assert.match(
        s.accent,
        /^(#[0-9a-f]{6}|var\(--[a-z0-9-]+\))$/i,
        `${s.id} accent must be a hex brand colour or a theme token`,
      );
    }
  });
});

describe('derived document properties', () => {
  /** A practitioner recognises these key names. Getting them wrong is worse
   *  than omitting them. */
  test('Purview writes MSIP_Label_<guid>_* keys', () => {
    const props = derivedProperties([{ source: 'purview', value: 'Confidential' }]);
    assert.ok(props.some((p) => /^MSIP_Label_[0-9a-f-]+_Name$/.test(p.label)));
    assert.equal(props.find((p) => p.label.endsWith('_Name'))?.value, 'Confidential');
    assert.ok(props.some((p) => p.label.endsWith('_Enabled')));
  });

  test('Fortra DCS writes the security label and its XML', () => {
    const props = derivedProperties([{ source: 'dcs', value: 'Restricted' }]);
    assert.equal(props.find((p) => p.label === 'bjDocumentSecurityLabel')?.value, 'Restricted');
    assert.ok(props.some((p) => p.label === 'bjDocumentLabelXML'));
  });

  /**
   * The teaching point of the whole feature: a Drive label lives in Drive.
   * Download the file and it carries nothing.
   */
  test('Google Drive writes nothing into the file', () => {
    assert.deepEqual(derivedProperties([{ source: 'google-drive', value: 'Confidential' }]), []);
  });

  test('a sublabel is rendered as parent \\ child', () => {
    const props = derivedProperties([
      { source: 'purview', value: 'Confidential', sublabel: 'All Employees' },
    ]);
    assert.equal(
      props.find((p) => p.label.endsWith('_Name'))?.value,
      'Confidential \\ All Employees',
    );
  });

  test('the applied date appears only when authored', () => {
    const without = derivedProperties([{ source: 'purview', value: 'X' }]);
    const withDate = derivedProperties([{ source: 'purview', value: 'X', appliedAt: '2026-01-02' }]);
    assert.equal(without.some((p) => p.label.endsWith('_SetDate')), false);
    assert.equal(withDate.find((p) => p.label.endsWith('_SetDate'))?.value, '2026-01-02');
  });

  /** The same label must always produce the same key, or a round would look
   *  different every time it is played. */
  test('the generated GUID is stable for a given label', () => {
    const a = derivedProperties([{ source: 'purview', value: 'Confidential' }]);
    const b = derivedProperties([{ source: 'purview', value: 'Confidential' }]);
    assert.deepEqual(a, b);
  });

  test('different labels produce different GUIDs', () => {
    const a = derivedProperties([{ source: 'purview', value: 'Confidential' }])[0].label;
    const b = derivedProperties([{ source: 'purview', value: 'Restricted' }])[0].label;
    assert.notEqual(a, b);
  });

  test('the GUID looks like a GUID', () => {
    const key = derivedProperties([{ source: 'purview', value: 'Confidential' }])[0].label;
    const guid = key.replace(/^MSIP_Label_/, '').replace(/_Name$/, '');
    assert.match(guid, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]+$/);
  });

  /** So the drawer flags the derived rows alongside the chip. */
  test('derived properties inherit the label suspect flag', () => {
    const props = derivedProperties([{ source: 'dcs', value: 'Internal', suspect: true }]);
    assert.ok(props.length > 0);
    assert.ok(props.every((p) => p.suspect === true));
  });

  test('multiple labels each contribute their own properties', () => {
    const props = derivedProperties([
      { source: 'purview', value: 'Confidential' },
      { source: 'dcs', value: 'Internal' },
    ]);
    assert.ok(props.some((p) => p.label.startsWith('MSIP_Label_')));
    assert.ok(props.some((p) => p.label === 'bjDocumentSecurityLabel'));
  });

  test('no labels means no properties', () => {
    assert.deepEqual(derivedProperties(undefined), []);
    assert.deepEqual(derivedProperties([]), []);
  });
});

describe('label normalisation', () => {
  test('rejects anything without a value', () => {
    assert.equal(normalizeLabel({ source: 'purview' }), null);
    assert.equal(normalizeLabel({ source: 'purview', value: '   ' }), null);
    assert.equal(normalizeLabel(null), null);
    assert.equal(normalizeLabel('Confidential'), null);
  });

  test('defaults a missing source to generic', () => {
    assert.equal(normalizeLabel({ value: 'Confidential' })?.source, 'generic');
  });

  test('suspect is strictly boolean true', () => {
    assert.equal(normalizeLabel({ value: 'X', suspect: 'yes' })?.suspect, false);
    assert.equal(normalizeLabel({ value: 'X', suspect: true })?.suspect, true);
  });
});
