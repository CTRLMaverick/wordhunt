import test from 'node:test';
import assert from 'node:assert/strict';
import { isEntryFor, lookup } from '../src/dictionary.js';

const entry = (stems, fl = 'noun') => ({ fl, meta: { stems } });
const reply = data => ({ ok: true, json: async () => data });

test('accepts listed spellings, not names, abbreviations or suggestions', () => {
  assert.ok(isEntryFor([entry(['cat', 'cats'])], 'cats'));
  assert.ok(!isEntryFor([entry(['Paris'], 'geographical name')], 'paris'));
  assert.ok(!isEntryFor([entry(['tv'], 'abbreviation')], 'tv'));
  assert.ok(!isEntryFor(['suggestion', 'another'], 'qqq'));
});

test('School is asked only when Collegiate does not answer', async () => {
  const env = { MW_COLLEGIATE: 'a', MW_SCHOOL: 'b' };
  const asked = [];
  const down = async url => {
    asked.push(url);
    return url.includes('collegiate') ? { ok: false } : reply([entry(['cat'])]);
  };
  assert.equal(await lookup('cat', env, down), true);
  assert.equal(asked.length, 2);
  assert.equal(await lookup('cat', env, async () => reply([])), false);
  assert.equal(await lookup('cat', env, async () => { throw new Error('offline'); }), null);
  assert.equal(await lookup('cat', {}), null);
});
