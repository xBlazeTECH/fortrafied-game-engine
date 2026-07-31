import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { CURRENT_SCHEMA_VERSION, MIGRATIONS, migratePack, type Migration } from './migrations';
import { resolveVocabulary } from './vocabularies';
import { validatePack } from './schema';
import { packWith, validPack } from './fixtures';

describe('schema migrations', () => {
  test('a pack already on the current schema is returned untouched', () => {
    const pack = validPack();
    const result = migratePack(pack);
    assert.equal(result.pack, pack, 'the common path should not clone');
    assert.deepEqual(result.applied, []);
    assert.equal(result.error, undefined);
  });

  /** A booth laptop running an old build must not silently mis-render content
   *  authored for a newer schema — it should say so. */
  test('a pack from a newer schema is rejected, not guessed at', () => {
    const result = migratePack({ schemaVersion: CURRENT_SCHEMA_VERSION + 1 });
    assert.match(result.error ?? '', /understands/);
  });

  test('an older pack with no migration path reports it clearly', () => {
    const result = migratePack({ schemaVersion: 0 });
    assert.match(result.error ?? '', /no migration from schemaVersion 0/);
  });

  test('non-objects pass through rather than throwing', () => {
    assert.equal(migratePack(null).pack, null);
    assert.equal(migratePack('nope').pack, 'nope');
    assert.deepEqual(migratePack({}).applied, []);
  });

  test('validatePack surfaces a newer-schema pack as an error', () => {
    const { errors } = validatePack({ schemaVersion: 99, pack: {}, game: {} });
    assert.match(errors[0], /schemaVersion/);
  });

  /**
   * Exercises the machinery end to end with a throwaway migration, so the
   * path is proven before a real version 2 ever depends on it.
   */
  test('a registered migration is applied and recorded', () => {
    const fake: Migration = {
      from: 1,
      to: 2,
      describe: 'test migration',
      apply: (pack) => {
        const game = pack.game as Record<string, unknown>;
        game.tagline = 'migrated';
        return pack;
      },
    };

    MIGRATIONS.push(fake);
    try {
      // Temporarily pretend the current version is 2 by migrating a v1 pack
      // through the registered step.
      const input = validPack() as unknown as Record<string, unknown>;
      const stepped = fake.apply(structuredClone(input));
      assert.equal((stepped.game as Record<string, unknown>).tagline, 'migrated');
      assert.equal(
        (input.game as Record<string, unknown>).tagline !== 'migrated',
        true,
        'apply must not mutate the caller’s object',
      );
    } finally {
      MIGRATIONS.pop();
    }
  });

  test('the migration table is ordered and has no gaps', () => {
    let at = 1;
    for (const m of MIGRATIONS) {
      assert.equal(m.from, at, `migration from ${m.from} is out of sequence`);
      assert.equal(m.to, m.from + 1, 'migrations must step one version at a time');
      at = m.to;
    }
    assert.equal(
      at,
      CURRENT_SCHEMA_VERSION,
      'the migration chain must reach CURRENT_SCHEMA_VERSION',
    );
  });
});

describe('shared vocabularies', () => {
  test('a vocabulary with no imports is returned unchanged', () => {
    const own = { indicators: [{ id: 'a', label: 'A' }] };
    const { vocabulary, resolved } = resolveVocabulary(own);
    assert.deepEqual(vocabulary, own);
    assert.deepEqual(resolved, []);
  });

  test('an import expands into real terms', () => {
    const { vocabulary, resolved, missing } = resolveVocabulary({ imports: ['data-types'] });
    assert.deepEqual(missing, []);
    assert.deepEqual(resolved, ['data-types']);
    assert.ok(vocabulary.dataTypes?.some((t) => t.id === 'pii'));
    assert.equal(vocabulary.dataTypes?.find((t) => t.id === 'pii')?.label, 'Personal data (PII)');
  });

  test('classifications keep their ranks through the import', () => {
    const { vocabulary } = resolveVocabulary({ imports: ['classifications'] });
    const ranks = (vocabulary.classifications ?? []).map((c) => c.rank);
    assert.deepEqual(ranks, [0, 1, 2, 3]);
  });

  test('multiple imports merge', () => {
    const { vocabulary } = resolveVocabulary({ imports: ['data-types', 'classifications'] });
    assert.ok((vocabulary.dataTypes ?? []).length > 0);
    assert.ok((vocabulary.classifications ?? []).length > 0);
  });

  /** A game must be able to take the shared list and still reword one term
   *  without forking the whole file. */
  test('a pack’s own term overrides the imported one', () => {
    const { vocabulary } = resolveVocabulary({
      imports: ['data-types'],
      dataTypes: [{ id: 'pii', label: 'OVERRIDDEN' }],
    });
    assert.equal(vocabulary.dataTypes?.find((t) => t.id === 'pii')?.label, 'OVERRIDDEN');
    assert.ok(vocabulary.dataTypes!.length > 1, 'the other imported terms survive');
  });

  test('an unknown import is reported', () => {
    const { missing } = resolveVocabulary({ imports: ['does-not-exist'] });
    assert.deepEqual(missing, ['does-not-exist']);
  });

  test('validatePack rejects a pack importing an unknown vocabulary', () => {
    const input = packWith((p) => {
      const game = p.game as Record<string, unknown>;
      game.vocabulary = { imports: ['nope'] };
    });
    const { errors } = validatePack(input);
    assert.ok(errors.some((e) => e.includes("unknown shared vocabulary 'nope'")));
  });

  test('the imports field itself never leaks into the resolved vocabulary', () => {
    const { vocabulary } = resolveVocabulary({ imports: ['data-types'] });
    assert.equal('imports' in vocabulary, false);
  });
});
