// Game rules, kept free of Cloudflare APIs so they can be tested with plain Node.
import { generateBoard, neighbors, scoreWord } from './board.js';
import * as anagrams from './games/anagrams.js';
import * as wordbites from './games/wordbites.js';

export const ROUND_MS = 90_000;
export const COUNTDOWN_MS = 4_000;
export const GRACE_MS = 3_000; // time for a last-second word to arrive
export const INVITE_MS = 7 * 24 * 3600 * 1000; // a Lax invite nobody joins
export const KEEP_MS = 30 * 24 * 3600 * 1000; // any other game, after its last activity
export const MAX_PLAYERS = { rush: 4, lax: 2 };

export class GameError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function onBoard(board, word) {
  const w = word.toUpperCase();
  const used = new Set();
  const walk = (i, k) => {
    if (board[i] !== w[k]) return false;
    if (k === w.length - 1) return true;
    used.add(i);
    const found = neighbors(i).some(n => !used.has(n) && walk(n, k + 1));
    used.delete(i);
    return found;
  };
  return board.some((_, i) => walk(i, 0));
}

// What differs between games: the puzzle, which words it allows, points and round length.
export const RULES = {
  wordhunt: { generate: generateBoard, fits: onBoard, score: w => scoreWord(w.length), roundMs: ROUND_MS },
  anagrams,
  wordbites,
};
const rules = state => RULES[state.game ?? 'wordhunt'];

export const scoreOf = (words, game = 'wordhunt') => words.reduce((sum, w) => sum + RULES[game].score(w), 0);

export function cleanName(name) {
  const n = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 20);
  if (!n) throw new GameError(400, 'Enter your name.');
  return n;
}

export function addPlayer(state, token, name) {
  if (state.mode === 'rush' && state.startsAt) throw new GameError(409, 'That game already started.');
  if (state.players.length >= MAX_PLAYERS[state.mode]) throw new GameError(409, 'That game is full.');
  const n = cleanName(name);
  if (state.players.some(p => p.name.toLowerCase() === n.toLowerCase())) {
    throw new GameError(409, 'Someone in this game already has that name.');
  }
  state.players.push({ token, name: n, words: [], done: false, startsAt: null, endsAt: null });
}

function findPlayer(state, token) {
  const p = state.players.find(p => p.token === token);
  if (!p) throw new GameError(403, 'You are not in this game.');
  return p;
}

export function start(state, token, now) {
  const me = findPlayer(state, token);
  if (state.mode === 'lax') {
    // Each Lax player runs their own clock. Calling this twice does not reset it.
    if (!me.startsAt) { me.startsAt = now; me.endsAt = now + rules(state).roundMs; }
    return;
  }
  if (state.players[0] !== me) throw new GameError(403, 'Only the host can start.');
  if (state.startsAt) return;
  if (state.players.length < 2) throw new GameError(409, 'Wait for at least one more player.');
  state.startsAt = now + COUNTDOWN_MS;
  for (const p of state.players) { p.startsAt = state.startsAt; p.endsAt = state.startsAt + rules(state).roundMs; }
}

export function submit(state, token, words, done, now, dictionary) {
  const me = findPlayer(state, token);
  if (!me.startsAt || now < me.startsAt) throw new GameError(409, 'Your round has not started.');
  if (me.done || now > me.endsAt + GRACE_MS) return; // too late, ignore
  if (!Array.isArray(words) || words.length > 600) throw new GameError(400, 'Bad word list.');
  const have = new Set(me.words);
  for (const raw of words) {
    const w = String(raw).toLowerCase();
    if (w.length >= 3 && w.length <= 16 && dictionary.has(w) && rules(state).fits(state.board, w)) have.add(w);
  }
  me.words = [...have];
  // Nobody finishes early: "done" only counts once the clock has run out.
  if (done && now >= me.endsAt - 1000) me.done = true;
}

// Is this word worth a dictionary lookup? Stops outsiders and made-up paths using up the quota.
export function canTry(state, token, word, now) {
  const me = findPlayer(state, token);
  if (!me.startsAt || now < me.startsAt) throw new GameError(409, 'Your round has not started.');
  return !me.done && now <= me.endsAt + GRACE_MS && /^[a-z]{3,16}$/.test(word)
    && !me.words.includes(word) && rules(state).fits(state.board, word);
}

// When the server should delete this game.
export const expiresAt = (state, now) =>
  state.mode === 'lax' && state.players.length < 2 ? state.createdAt + INVITE_MS : now + KEEP_MS;

// A Lax invite can be deleted by its sender only while nobody else has joined.
export function assertCanDelete(state, token) {
  findPlayer(state, token);
  if (state.mode !== 'lax' || state.players.length > 1) {
    throw new GameError(409, 'Someone already joined that game, so it cannot be deleted.');
  }
}

const finished = (p, now) =>p.done || (p.endsAt !== null && now > p.endsAt + GRACE_MS);

export const isComplete = (state, now) =>
  state.players.length >= 2 && state.players.every(p => finished(p, now));

// What one player is allowed to see. Other people's scores and words stay hidden
// until everyone has finished.
export function view(state, token, now) {
  const me = state.players.find(p => p.token === token);
  const complete = isComplete(state, now);
  const out = {
    mode: state.mode,
    game: state.game ?? 'wordhunt',
    now,
    createdAt: state.createdAt,
    started: Boolean(state.startsAt),
    full: state.players.length >= MAX_PLAYERS[state.mode],
    complete,
    players: state.players.map(p => ({
      name: p.name,
      you: p === me,
      status: finished(p, now) ? 'done' : p.startsAt ? 'playing' : 'waiting',
    })),
  };
  if (!me) return out;

  const playing = me.startsAt !== null && now >= me.startsAt - 300;
  out.you = {
    name: me.name,
    host: state.players[0] === me,
    startsAt: me.startsAt,
    endsAt: me.endsAt,
    done: finished(me, now),
    words: me.words,
    score: scoreOf(me.words, out.game),
  };
  if (playing) out.board = state.board;

  if (complete) {
    const ranked = state.players
      .map(p => ({ name: p.name, you: p === me, score: scoreOf(p.words, out.game), words: p.words }))
      .sort((a, b) => b.score - a.score);
    ranked.forEach((r, i) => { r.rank = i && r.score === ranked[i - 1].score ? ranked[i - 1].rank : i + 1; });
    out.results = ranked;
  }
  return out;
}
