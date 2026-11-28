import test from 'node:test';
import assert from 'node:assert/strict';
import { GRACE_MS, ROUND_MS, addPlayer, onBoard, start, submit, view } from '../src/game.js';

const board = 'CATSDOGEXXXXXXXX'.split('');
const dict = new Set(['cat', 'cats', 'dog', 'zebra']);
const game = mode => ({ mode, board, createdAt: 0, startsAt: null, players: [] });

function pair(mode) {
  const s = game(mode);
  addPlayer(s, 'a', 'Ann');
  addPlayer(s, 'b', 'Bo');
  return s;
}

test('words must follow adjacent tiles without reuse', () => {
  assert.ok(onBoard(board, 'cats'));
  assert.ok(!onBoard(board, 'tact'));
  assert.ok(!onBoard(board, 'zebra'));
});

test('rush: only the host starts, nobody joins late, five is too many', () => {
  const s = pair('rush');
  assert.throws(() => start(s, 'b', 0), /host/);
  addPlayer(s, 'c', 'Cy');
  addPlayer(s, 'd', 'Di');
  assert.throws(() => addPlayer(s, 'e', 'Ed'), /full/);
  const t = pair('rush');
  start(t, 'a', 0);
  assert.throws(() => addPlayer(t, 'c', 'Cy'), /started/);
});

test('rush: scores stay hidden until every player finishes, no early finish', () => {
  const s = pair('rush');
  start(s, 'a', 0);
  const { startsAt, endsAt } = s.players[0];
  assert.equal(view(s, 'a', 0).board, undefined);
  submit(s, 'a', ['cats', 'zebra', 'qqq'], true, startsAt + 10, dict);
  assert.deepEqual(s.players[0].words, ['cats']);
  assert.equal(s.players[0].done, false);
  submit(s, 'a', ['cats'], true, endsAt, dict);
  assert.equal(view(s, 'b', endsAt).results, undefined);
  submit(s, 'b', ['dog'], true, endsAt + 500, dict);
  const v = view(s, 'b', endsAt + 500);
  assert.deepEqual(v.results.map(r => [r.name, r.score, r.rank]), [['Ann', 400, 1], ['Bo', 100, 2]]);
});

test('rush: a player who disconnects does not block the results', () => {
  const s = pair('rush');
  start(s, 'a', 0);
  assert.ok(view(s, 'a', s.players[0].endsAt + GRACE_MS + 1).complete);
});

test('lax: separate clocks, restart does not reset, late words ignored', () => {
  const s = pair('lax');
  start(s, 'a', 1000);
  start(s, 'a', 50_000);
  assert.equal(s.players[0].endsAt, 1000 + ROUND_MS);
  submit(s, 'a', ['cat'], false, 2000, dict);
  submit(s, 'a', ['dog'], false, 1000 + ROUND_MS + GRACE_MS + 1, dict);
  assert.deepEqual(s.players[0].words, ['cat']);
  const waiting = view(s, 'b', 500_000);
  assert.equal(waiting.complete, false);
  assert.equal(waiting.board, undefined);
  assert.equal(waiting.results, undefined);
  start(s, 'b', 500_000);
  assert.ok(view(s, 'a', 500_000 + ROUND_MS + GRACE_MS + 1).complete);
});

test('lax: a game with no opponent yet is never complete', () => {
  const s = game('lax');
  addPlayer(s, 'a', 'Ann');
  start(s, 'a', 0);
  assert.equal(view(s, 'a', 10_000_000).complete, false);
});

test('delete: only the sender, and only before anyone joins', async () => {
  const { assertCanDelete } = await import('../src/game.js');
  const s = game('lax');
  addPlayer(s, 'a', 'Ann');
  assert.throws(() => assertCanDelete(s, 'stranger'), /not in this game/);
  assertCanDelete(s, 'a');
  addPlayer(s, 'b', 'Bo');
  assert.throws(() => assertCanDelete(s, 'a'), /already joined/);
});

test('expiry: an unjoined invite lasts 7 days, other games 30 after last activity', async () => {
  const { expiresAt, INVITE_MS, KEEP_MS } = await import('../src/game.js');
  const s = game('lax');
  addPlayer(s, 'a', 'Ann');
  assert.equal(expiresAt(s, 5000), INVITE_MS);
  addPlayer(s, 'b', 'Bo');
  assert.equal(expiresAt(s, 5000), 5000 + KEEP_MS);
  assert.equal(expiresAt(game('rush'), 5000), 5000 + KEEP_MS);
});
