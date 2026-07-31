import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { ARTIFACT_RENDERER_IDS, INTERACTION_IDS, isKnownInteraction, isKnownRenderer } from './registry-ids';

/**
 * The React registries live under app/ and can't be imported by a Node test
 * without a JSX pipeline, so this asserts the invariant from the data side:
 * the id lists are well-formed and the lookups agree with them.
 *
 * The complementary check — that every id has a component — is enforced at
 * compile time instead: ARTIFACTS and INTERACTIONS are typed as
 * Record<KnownRendererId, …> / Record<KnownInteractionId, …>, so omitting an
 * id fails `tsc`. Between the two, the lists and the implementations cannot
 * drift apart unnoticed.
 */
describe('registry ids', () => {
  test('interaction ids are unique', () => {
    assert.equal(new Set(INTERACTION_IDS).size, INTERACTION_IDS.length);
  });

  test('renderer ids are unique', () => {
    assert.equal(new Set(ARTIFACT_RENDERER_IDS).size, ARTIFACT_RENDERER_IDS.length);
  });

  test('all ids are kebab-case', () => {
    const kebab = /^[a-z0-9]+(-[a-z0-9]+)*$/;
    for (const id of [...INTERACTION_IDS, ...ARTIFACT_RENDERER_IDS]) {
      assert.ok(kebab.test(id), `'${id}' is not kebab-case`);
    }
  });

  test('the three MVP games have their interactions', () => {
    for (const id of ['verdict', 'classify', 'spot-diff']) {
      assert.ok(isKnownInteraction(id), `missing interaction '${id}'`);
    }
  });

  test('the MVP ships three renderers per game', () => {
    const comms = ['email', 'sms', 'mfa-push'];
    const docs = ['doc', 'sheet', 'email']; // email is shared across both games
    const config = ['code-pane', 'table-pane', 'hash-pane'];
    for (const id of [...comms, ...docs, ...config]) {
      assert.ok(isKnownRenderer(id), `missing renderer '${id}'`);
    }
  });

  test('unknown ids are rejected', () => {
    assert.equal(isKnownInteraction('telepathy'), false);
    assert.equal(isKnownRenderer('hologram'), false);
  });
});
