import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { validatePack } from './schema';
import { diffRound, packWith, validPack } from './fixtures';

/** Asserts at least one message contains the fragment, and shows all of them
 *  on failure — a validator test that says only "expected 1 to be 0" is
 *  useless when the message text is the thing under test. */
function assertMessage(messages: string[], fragment: string) {
  assert.ok(
    messages.some((m) => m.includes(fragment)),
    `expected a message containing "${fragment}"\ngot:\n  ${messages.join('\n  ') || '(none)'}`,
  );
}

describe('validatePack — happy path', () => {
  test('accepts a well-formed pack', () => {
    const { pack, errors } = validatePack(validPack());
    assert.deepEqual(errors, []);
    assert.ok(pack);
    assert.equal(pack.game.rounds.length, 2);
  });

  test('accepts a valid spot-diff round', () => {
    const input = packWith((p) => {
      const game = p.game as Record<string, unknown>;
      game.rounds = [diffRound()];
      (game.rules as Record<string, unknown>).roundCount = 1;
    });
    const { errors } = validatePack(input);
    assert.deepEqual(errors, []);
  });
});

describe('validatePack — structural', () => {
  test('rejects a non-object', () => {
    assertMessage(validatePack('nope').errors, 'root: expected an object');
  });

  /** Migrations now intercept an out-of-range version, and say what to do
   *  about it rather than just naming the expected number. */
  test('rejects a pack from a newer schema and explains why', () => {
    assertMessage(validatePack({ schemaVersion: 2 }).errors, 'Update the app');
  });

  test('rejects a pack from an older schema with no migration path', () => {
    assertMessage(validatePack({ schemaVersion: 0 }).errors, 'no migration from schemaVersion 0');
  });

  test('requires pack.id to be kebab-case', () => {
    const input = packWith((p) => {
      (p.pack as Record<string, unknown>).id = 'Test_Game';
    });
    assertMessage(validatePack(input).errors, 'must be kebab-case');
  });

  test('requires game.id to match pack.id', () => {
    const input = packWith((p) => {
      (p.game as Record<string, unknown>).id = 'other-game';
    });
    assertMessage(validatePack(input).errors, "must match pack.id 'test-game'");
  });

  test('rejects a non-hex accent', () => {
    const input = packWith((p) => {
      (p.game as Record<string, unknown>).accent = 'cyan';
    });
    assertMessage(validatePack(input).errors, 'must be a 6-digit hex color');
  });
});

describe('validatePack — rounds', () => {
  test('rejects an unknown interaction', () => {
    const input = packWith((p) => {
      rounds(p)[0].interaction = 'telepathy';
    });
    assertMessage(validatePack(input).errors, "unknown interaction 'telepathy'");
  });

  test('warns but does not reject an unknown renderer', () => {
    const input = packWith((p) => {
      (rounds(p)[0].artifact as Record<string, unknown>).renderer = 'hologram';
    });
    const { errors, warnings } = validatePack(input);
    assert.deepEqual(errors, [], 'an unknown renderer must not fail the pack');
    assertMessage(warnings, "unknown renderer 'hologram'");
  });

  test('rejects duplicate round ids', () => {
    const input = packWith((p) => {
      rounds(p)[1].id = 'r1';
    });
    assertMessage(validatePack(input).errors, "duplicate round id 'r1'");
  });

  test('rejects roundCount greater than the authored pool', () => {
    const input = packWith((p) => {
      ((p.game as Record<string, unknown>).rules as Record<string, unknown>).roundCount = 9;
    });
    assertMessage(validatePack(input).errors, 'exceeds the 2 authored rounds');
  });

  test('rejects an invalid verdict answer', () => {
    const input = packWith((p) => {
      (rounds(p)[0].answer as Record<string, unknown>).primary = 'maybe';
    });
    assertMessage(validatePack(input).errors, "expected 'legitimate' | 'suspicious'");
  });

  test('reports the path of the offending round', () => {
    const input = packWith((p) => {
      (rounds(p)[1].answer as Record<string, unknown>).primary = 'maybe';
    });
    assertMessage(validatePack(input).errors, 'game.rounds[1].answer.primary');
  });
});

describe('validatePack — vocabulary references', () => {
  test('rejects an answer term that is not in the vocabulary', () => {
    const input = packWith((p) => {
      (rounds(p)[0].answer as Record<string, unknown>).bonus = ['lookalike-domian'];
    });
    assertMessage(validatePack(input).errors, "unknown term 'lookalike-domian'");
  });

  test('rejects a bonusOptions term that is not in the vocabulary', () => {
    const input = packWith((p) => {
      (rounds(p)[0].bonusOptions as string[]).push('vibes');
    });
    assertMessage(validatePack(input).errors, "unknown term 'vibes'");
  });

  test('rejects a correct term the player was never offered', () => {
    const input = packWith((p) => {
      rounds(p)[0].bonusOptions = ['credential-request', 'shortened-url', 'qr-code-lure'];
    });
    assertMessage(validatePack(input).errors, 'unwinnable');
  });

  test('warns when there are too few distractors', () => {
    const input = packWith((p) => {
      rounds(p)[0].bonusOptions = ['lookalike-domain', 'urgent-language', 'shortened-url'];
    });
    assertMessage(validatePack(input).warnings, 'too few to make the choice meaningful');
  });

  test('accepts an empty bonus answer — "nothing to find here"', () => {
    const { errors } = validatePack(validPack());
    assert.deepEqual(errors, []);
  });

  test('rejects a bonus kind with no matching vocabulary', () => {
    const input = packWith((p) => {
      ((p.game as Record<string, unknown>).bonus as Record<string, unknown>).kind = 'severity';
    });
    assertMessage(validatePack(input).errors, 'matching vocabulary list is empty');
  });
});

describe('validatePack — classifications', () => {
  test('rejects non-contiguous ranks', () => {
    const input = packWith((p) => {
      const v = (p.game as Record<string, unknown>).vocabulary as Record<string, unknown>;
      (v.classifications as Array<Record<string, unknown>>)[3].rank = 7;
    });
    assertMessage(validatePack(input).errors, 'ranks must be contiguous from 0');
  });

  test('rejects duplicate ranks', () => {
    const input = packWith((p) => {
      const v = (p.game as Record<string, unknown>).vocabulary as Record<string, unknown>;
      (v.classifications as Array<Record<string, unknown>>)[3].rank = 2;
    });
    assertMessage(validatePack(input).errors, 'duplicate rank 2');
  });

  test('rejects a classify answer outside the vocabulary', () => {
    const input = packWith((p) => {
      const r = rounds(p)[0];
      r.interaction = 'classify';
      (r.answer as Record<string, unknown>).primary = 'top-secret';
    });
    assertMessage(validatePack(input).errors, "unknown classification 'top-secret'");
  });
});

describe('validatePack — spot-diff', () => {
  test('rejects an answer line id that does not exist', () => {
    const input = packWith((p) => {
      const round = diffRound();
      (round.answer as Record<string, unknown>).primary = { lineIds: ['r99'] };
      setRounds(p, [round]);
    });
    assertMessage(validatePack(input).errors, "'r99' does not match any line");
  });

  test('rejects an answer line that is not marked risky', () => {
    const input = packWith((p) => {
      const round = diffRound();
      (round.answer as Record<string, unknown>).primary = { lineIds: ['r2'] };
      setRounds(p, [round]);
    });
    assertMessage(validatePack(input).errors, "'r2' is not marked risky");
  });

  test('rejects a diff pointing at a nonexistent line', () => {
    const input = packWith((p) => {
      const round = diffRound();
      const payload = (round.artifact as Record<string, unknown>).payload as Record<string, unknown>;
      (payload.diffs as Array<Record<string, unknown>>)[1].lineId = 'ghost';
      setRounds(p, [round]);
    });
    assertMessage(validatePack(input).errors, "'ghost' does not match any line");
  });

  test('warns when a round has no benign diffs to hide the risky one among', () => {
    const input = packWith((p) => {
      const round = diffRound();
      const payload = (round.artifact as Record<string, unknown>).payload as Record<string, unknown>;
      payload.diffs = [(payload.diffs as unknown[])[0]];
      setRounds(p, [round]);
    });
    assertMessage(validatePack(input).warnings, 'nothing to judge');
  });
});

describe('validatePack — config blocks', () => {
  test('rejects a warn threshold at or above the round limit', () => {
    const input = packWith((p) => {
      ((p.game as Record<string, unknown>).timing as Record<string, unknown>).warnAtSeconds = 15;
    });
    assertMessage(validatePack(input).errors, 'must be less than perRoundSeconds');
  });

  test('rejects an out-of-range overCreditFactor', () => {
    const input = packWith((p) => {
      ((p.game as Record<string, unknown>).scoring as Record<string, unknown>).overCreditFactor = 1.5;
    });
    assertMessage(validatePack(input).errors, 'must be between 0 and 1');
  });

  test('rejects a zero difficulty multiplier', () => {
    const input = packWith((p) => {
      const s = (p.game as Record<string, unknown>).scoring as Record<string, unknown>;
      (s.difficultyMultiplier as Record<string, unknown>).hard = 0;
    });
    assertMessage(validatePack(input).errors, 'must be a number greater than 0');
  });

  test('rejects an unknown bonus kind', () => {
    const input = packWith((p) => {
      ((p.game as Record<string, unknown>).bonus as Record<string, unknown>).kind = 'vibes';
    });
    assertMessage(validatePack(input).errors, 'game.bonus.kind: expected one of');
  });
});

/* ===== helpers =========================================================== */

function rounds(p: Record<string, unknown>): Array<Record<string, unknown>> {
  return (p.game as Record<string, unknown>).rounds as Array<Record<string, unknown>>;
}

function setRounds(p: Record<string, unknown>, next: Array<Record<string, unknown>>) {
  const game = p.game as Record<string, unknown>;
  game.rounds = next;
  (game.rules as Record<string, unknown>).roundCount = next.length;
}
