import { DurableObject } from 'cloudflare:workers';
import wordList from './words.txt';
import { GameError, RULES, addPlayer, assertCanDelete, canTry, expiresAt, start, submit, view } from './game.js';
import { lookup } from './dictionary.js';

let dictionary;
const getDictionary = () => (dictionary ??= new Set(wordList.split('\n')));

const LOCK_MS = 60_000;
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const randomId = length =>
  [...crypto.getRandomValues(new Uint8Array(length))].map(b => ALPHABET[b % ALPHABET.length]).join('');

async function hash(password, salt) {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return btoa(String.fromCharCode(...new Uint8Array(digest)));
}

// One Game object per room or invite. Errors are returned as values because
// custom error fields do not survive the call back to the Worker.
export class Game extends DurableObject {
  async run(fn) {
    try {
      return { ok: true, body: await fn() };
    } catch (e) {
      if (!(e instanceof GameError)) throw e;
      return { ok: false, status: e.status, error: e.message };
    }
  }

  async load() {
    const state = await this.ctx.storage.get('state');
    if (!state) throw new GameError(404, 'Game not found.');
    return state;
  }

  async save(state) {
    await this.ctx.storage.put('state', state);
    await this.ctx.storage.setAlarm(expiresAt(state, Date.now()));
  }

  async alarm() { await this.ctx.storage.deleteAll(); }

  create({ mode, game, name, password }) {
    return this.run(() => this.ctx.blockConcurrencyWhile(async () => {
      if (await this.ctx.storage.get('state')) return null; // id already taken
      const seed = crypto.getRandomValues(new Uint32Array(1))[0] || 1;
      const state = {
        mode, game, board: RULES[game].generate(seed), createdAt: Date.now(),
        startsAt: null, players: [], fails: 0, lockedUntil: 0,
      };
      if (mode === 'rush') {
        if (!password || String(password).length < 3) {
          return { error: 'Pick a password of at least 3 characters.' };
        }
        state.salt = randomId(12);
        state.passHash = await hash(password, state.salt);
      }
      const token = crypto.randomUUID();
      try { addPlayer(state, token, name); }
      catch (e) { return { error: e.message }; }
      await this.save(state);
      return { token };
    }));
  }

  join({ name, password }) {
    return this.run(() => this.ctx.blockConcurrencyWhile(async () => {
      try {
        const state = await this.load();
        if (state.mode === 'rush') {
          if (Date.now() < state.lockedUntil) throw new GameError(429, 'Too many wrong passwords. Wait a minute.');
          if (await hash(password ?? '', state.salt) !== state.passHash) {
            if (++state.fails >= 10) { state.fails = 0; state.lockedUntil = Date.now() + LOCK_MS; }
            await this.save(state);
            throw new GameError(403, 'Wrong password.');
          }
        }
        const token = crypto.randomUUID();
        addPlayer(state, token, name);
        await this.save(state);
        return { token };
      } catch (e) {
        // Throwing inside blockConcurrencyWhile would reset the object.
        if (e instanceof GameError) return { error: e.message, status: e.status };
        throw e;
      }
    }));
  }

  start(token) {
    return this.run(async () => {
      const state = await this.load();
      start(state, token, Date.now());
      await this.save(state);
      return view(state, token, Date.now());
    });
  }

  canTry(token, word, at) {
    return this.run(async () => ({ eligible: canTry(await this.load(), token, word, at) }));
  }

  // `at` is when the request arrived, so a slow lookup never costs a player a word.
  record(token, { word, done, at }) {
    return this.run(async () => {
      const state = await this.load();
      submit(state, token, word ? [word] : [], done, at, new Set([word]));
      await this.save(state);
      return view(state, token, Date.now());
    });
  }

  remove(token) {
    return this.run(() => this.ctx.blockConcurrencyWhile(async () => {
      try {
        assertCanDelete(await this.load(), token);
      } catch (e) {
        if (e instanceof GameError) return { error: e.message, status: e.status };
        throw e;
      }
      await this.ctx.storage.deleteAlarm();
      await this.ctx.storage.deleteAll();
      return {};
    }));
  }

  peek(token) {
    return this.run(async () => view(await this.load(), token, Date.now()));
  }
}

// One shared memory of past answers, to stay inside Merriam-Webster's daily limit.
export class Words extends DurableObject {
  async get(word) { return (await this.ctx.storage.get(word)) ?? null; }
  async put(word, valid) { await this.ctx.storage.put(word, valid); }
}

async function isWord(env, word) {
  const cache = env.WORDS.get(env.WORDS.idFromName('all'));
  const known = await cache.get(word);
  if (known !== null) return known;
  const answer = await lookup(word, env);
  // No answer from Merriam-Webster: use the built-in list, and don't remember it.
  if (answer === null) return getDictionary().has(word);
  await cache.put(word, answer);
  return answer;
}

const json = (body, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

function reply(result, extra = {}) {
  if (!result.ok) return json({ error: result.error }, result.status);
  if (result.body?.error) return json({ error: result.body.error }, result.body.status ?? 400);
  return json({ ...result.body, ...extra });
}

const stub = (env, id) => env.GAMES.get(env.GAMES.idFromName(id));

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    const match = pathname.match(/^\/api\/games(?:\/([A-Z0-9]{5,12}))?(?:\/(join|start|words))?$/);
    if (!match) return json({ error: 'Not found.' }, 404);
    const [, id, action] = match;
    const token = request.headers.get('x-player') ?? '';

    let body = {};
    if (request.method === 'POST') {
      const text = await request.text();
      if (text.length > 20_000) return json({ error: 'Request too large.' }, 413);
      try { body = JSON.parse(text || '{}') ?? {}; }
      catch { return json({ error: 'Bad request.' }, 400); }
    }

    if (!id) {
      if (request.method !== 'POST' || action) return json({ error: 'Not found.' }, 404);
      const mode = body.mode === 'lax' ? 'lax' : 'rush';
      for (let attempt = 0; attempt < 5; attempt++) {
        // Short codes for rooms people type; long unguessable ids for invite links.
        const newId = randomId(mode === 'rush' ? 5 : 12);
        const game = Object.hasOwn(RULES, body.game) ? body.game : 'wordhunt';
        const result = await stub(env, newId).create({ ...body, mode, game });
        if (result.ok && result.body === null) continue;
        return reply(result, { id: newId });
      }
      return json({ error: 'Could not create a game. Try again.' }, 503);
    }

    const game = stub(env, id);
    if (request.method === 'GET' && !action) return reply(await game.peek(token));
    if (request.method === 'DELETE' && !action) return reply(await game.remove(token));
    if (request.method !== 'POST') return json({ error: 'Not found.' }, 404);
    if (action === 'join') return reply(await game.join(body));
    if (action === 'start') return reply(await game.start(token));
    if (action === 'words') {
      const at = Date.now();
      const word = typeof body.word === 'string' ? body.word.toLowerCase() : '';
      let valid = false;
      if (word) {
        const check = await game.canTry(token, word, at);
        if (!check.ok) return reply(check);
        valid = check.body.eligible && await isWord(env, word);
      }
      const done = body.done === true;
      return reply(await game.record(token, { word: valid ? word : '', done, at }), { valid });
    }
    return json({ error: 'Not found.' }, 404);
  },
};
