// Plays both modes against a running dev server (npm run dev). Takes about 100 seconds.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RULES, onBoard } from '../src/game.js';

const BASE = process.env.BASE || 'http://127.0.0.1:8787';
const words = readFileSync(new URL('../src/words.txt', import.meta.url), 'utf8').split('\n').filter(Boolean);
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function api(path, token, body) {
  const res = await fetch(`${BASE}/api/games${path}`, {
    method: body ? 'POST' : 'GET',
    headers: token ? { 'x-player': token } : {},
    body: body && JSON.stringify(body),
  });
  return { status: res.status, ...(await res.json()) };
}

// Time Rush
const host = await api('', null, { mode: 'rush', name: 'Ann', password: 'pizza' });
assert.equal(host.status, 200, JSON.stringify(host));
const room = `/${host.id}`;
assert.equal((await api(`${room}/join`, null, { name: 'Bo', password: 'nope' })).status, 403);
const guest = await api(`${room}/join`, null, { name: 'Bo', password: 'pizza' });
assert.equal(guest.status, 200, JSON.stringify(guest));
assert.equal((await api(`${room}/start`, guest.token, {})).status, 403);
assert.equal((await api(`${room}/start`, host.token, {})).status, 200);

// Lax, played while the Rush clock runs
const sender = await api('', null, { mode: 'lax', name: 'Cy' });
const lax = `/${sender.id}`;
assert.equal(sender.id.length, 12);
const mine = await api(`${lax}/start`, sender.token, {});
assert.equal(mine.board.length, 16);
const friend = await api(`${lax}/join`, null, { name: 'Di' });
assert.equal((await api(`${lax}/join`, null, { name: 'Ed' })).status, 409);
assert.equal((await api(lax, friend.token)).board, undefined);

await sleep(4500);
const live = await api(room, host.token);
let accepted = 0;
for (const word of words.filter(w => onBoard(live.board, w)).slice(0, 8)) {
  if ((await api(`${room}/words`, host.token, { word })).valid) accepted++;
}
assert.ok(accepted > 0, 'no words accepted');
assert.equal((await api(`${room}/words`, host.token, { word: 'qqqq' })).valid, false);
const mid = await api(`${room}/words`, host.token, { done: true });
assert.equal(mid.you.done, false, 'cannot finish early');
assert.equal(mid.you.words.length, accepted);
console.log(`board ${live.board.join('')}: ${words.filter(w => onBoard(live.board, w)).length} words available`);

await sleep(live.you.endsAt - live.now + 200);
await api(`${room}/words`, host.token, { done: true });
const end = await api(`${room}/words`, guest.token, { done: true });
assert.equal(end.complete, true);
assert.deepEqual(end.results.map(r => r.name), ['Ann', 'Bo']);

const waiting = await api(lax, sender.token);
assert.equal(waiting.complete, false);
assert.equal(waiting.results, undefined);
await api(`${lax}/start`, friend.token, {});
assert.equal((await api(lax, '')).board, undefined);

for (const game of ['anagrams', 'wordbites']) {
  const p = await api('', null, { mode: 'lax', game, name: 'Fi' });
  const g = await api(`/${p.id}/start`, p.token, {});
  assert.equal(g.game, game);
  const word = words.find(w => w.length === 3 && RULES[game].fits(g.board, w));
  const sent = await api(`/${p.id}/words`, p.token, { word });
  assert.equal(sent.status, 200, JSON.stringify(sent));
  assert.equal((await api(`/${p.id}`, p.token, null)).game, game);
  assert.equal((await fetch(`${BASE}/api/games/${p.id}`, { method: 'DELETE', headers: { 'x-player': p.token } })).status, 200);
  assert.equal((await api(`/${p.id}`)).status, 404);
}

assert.equal((await api('/ZZZZZ')).status, 404);
console.log('Time Rush and Lax flows passed');
