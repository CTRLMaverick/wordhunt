// Screens: home -> (join) -> lobby -> play -> results, plus "My games" for Lax and "History".
import { GAMES, renderTabs, applyTheme } from '/tabs.js';
import * as anagrams from '/games/anagrams.js';
import * as wordbites from '/games/wordbites.js';

const app = document.getElementById('app');

// Points by word length (longer words get the last value). Must match the server's rules.
const INFO = {
  wordhunt: { seconds: 90, points: [0, 0, 0, 100, 400, 800, 1400, 2000, 2600, 3400, 4200] },
  anagrams: { seconds: 60, points: [0, 0, 0, 100, 400, 1200, 2000], ui: anagrams },
  wordbites: { seconds: 80, points: [0, 0, 0, 100, 400, 800, 1400, 1800, 2200, 2600], ui: wordbites },
};
const scoreWord = (w, game = 'wordhunt') => {
  const { points } = INFO[game];
  return points[Math.min(w.length, points.length - 1)];
};
const gameName = id => GAMES.find(g => g.id === id)?.name ?? 'Word Hunt';

let activeTab = localStorage.getItem('wh.tab') || 'wordhunt';
function setTheme(id) {
  applyTheme(id);
  document.querySelector('.app-title').textContent = id === 'mystery' ? 'Word Games' : gameName(id);
}

// ── storage ──
const store = {
  get games() { return JSON.parse(localStorage.getItem('wh.games') || '{}'); },
  save(id, game) { localStorage.setItem('wh.games', JSON.stringify({ ...this.games, [id]: game })); },
  drop(id) { const g = this.games; delete g[id]; localStorage.setItem('wh.games', JSON.stringify(g)); },
  get name() { return localStorage.getItem('wh.name') || ''; },
  set name(v) { localStorage.setItem('wh.name', v); },
  // Finished games are copied here, so they outlive the server's copy.
  get history() { return JSON.parse(localStorage.getItem('wh.history') || '{}'); },
  record(id, v) {
    const entry = { mode: v.mode, game: v.game, at: v.createdAt, results: v.results };
    localStorage.setItem('wh.history', JSON.stringify({ ...this.history, [id]: entry }));
  },
};

const INVITE_DAYS = 7;

async function api(path, { token, body, method } = {}) {
  const res = await fetch('/api/games' + path, {
    method: method ?? (body ? 'POST' : 'GET'),
    headers: token ? { 'x-player': token } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something went wrong.'), { status: res.status });
  return data;
}

// ── DOM helper (text is always set as text, so names cannot inject HTML) ──
function el(tag, props = {}, ...kids) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids.flat().filter(k => k !== null && k !== false));
  return node;
}
const button = (label, onclick, kind = 'primary') => el('button', { className: `btn btn-${kind}`, onclick }, label);
const input = (placeholder, props = {}) => el('input', { className: 'name-input', placeholder, maxLength: 20, ...props });
const card = (...kids) => el('div', { className: 'lobby-card' }, ...kids);
const note = text => el('p', { className: 'mono' }, text);
const show = (...kids) => app.replaceChildren(...kids.flat().filter(Boolean));

// Each navigation gets a new generation; anything older stops polling.
let generation = 0;
let timers = [];
let leave = null;
function reset() {
  leave?.();
  leave = null;
  generation++;
  timers.forEach(clearTimeout);
  timers = [];
  return generation;
}
const later = (fn, ms) => timers.push(setTimeout(fn, ms));

const gameLink = id => `${location.origin}/#/g/${id}`;

function copyButton(label, text) {
  const b = button(label, async () => {
    try { await navigator.clipboard.writeText(text); b.textContent = 'Copied!'; }
    catch { prompt('Copy this:', text); }
    setTimeout(() => (b.textContent = label), 2000);
  }, 'secondary');
  return b;
}

// Runs an action from a button, showing any error underneath.
function act(error, fn) {
  return async event => {
    const b = event.currentTarget;
    b.disabled = true;
    error.textContent = '';
    try { await fn(); }
    catch (e) { error.textContent = e.message; }
    b.disabled = false;
  };
}

const wordChip = (w, game) => el('div', { className: 'chip' }, `${w.toUpperCase()} `, el('span', { className: 'pts' }, `+${scoreWord(w, game).toLocaleString()}`));
// End-of-round list: each word spelled in little tiles, with its points underneath.
const wordTiles = (w, game) => el('div', { className: `word-item${w.length > 9 ? ' long' : ''}` },
  el('div', { className: 'mini-tiles' }, [...w.toUpperCase()].map(letter => el('span', { className: 'mini-tile' }, letter))),
  el('span', { className: 'word-points' }, `+${scoreWord(w, game).toLocaleString()}`));
const wordChips = (words, game) => words.length
  ? el('div', { className: 'word-columns' }, [...words].sort((a, b) => b.length - a.length || a.localeCompare(b)).map(w => wordTiles(w, game)))
  : note('No words found.');

// ── home ──
function home() {
  reset();
  setTheme(activeTab);
  const tabs = renderTabs(activeTab, id => {
    activeTab = id;
    localStorage.setItem('wh.tab', id);
    home();
  });
  if (!INFO[activeTab]) {
    return show(tabs, card(el('div', { className: 'lobby-title' }, 'Coming soon'), note('A new word game is on the way.')), historyButton());
  }
  const error = el('p', { className: 'mono error' });
  const name = input('Your name', { value: store.name });
  const password = input('Room password', { type: 'password' });
  const code = input('Room code', { maxLength: 5, autocapitalize: 'characters' });

  const create = async mode => {
    store.name = name.value.trim();
    const { id, token } = await api('', { body: { mode, game: activeTab, name: name.value, password: password.value } });
    store.save(id, { token, mode, at: Date.now() });
    location.hash = `#/g/${id}`;
  };

  show(
    tabs,
    card(
      el('div', { className: 'lobby-title' }, 'Time Rush'),
      note(`Up to 4 players, same letters, same ${INFO[activeTab].seconds} seconds.`),
      name, password,
      button('Create room', act(error, () => create('rush'))),
      code,
      button('Join room', act(error, async () => {
        const id = code.value.trim().toUpperCase();
        if (!id) throw new Error('Enter the room code.');
        store.name = name.value.trim();
        location.hash = `#/g/${id}`;
      }), 'secondary'),
    ),
    card(
      el('div', { className: 'lobby-title' }, 'Lax'),
      note('Send a friend a puzzle. Each of you plays it whenever you like.'),
      button('New Lax game', act(error, () => create('lax'))),
      button('My games', () => (location.hash = '#/games'), 'secondary'),
    ),
    error,
    historyButton(),
  );
}

const historyButton = () => el('button', { className: 'history-button', onclick: () => (location.hash = '#/history') }, 'History');

const rowButton = (label, onclick) =>
  el('button', { className: 'delete-game', ariaLabel: label, title: label, onclick }, '✕');

// A finished game leaves this list but stays in History.
function clearButton(id) {
  return rowButton('Clear from My games', () => {
    if (!confirm('Clear this from My games? It stays in your History.')) return;
    store.save(id, { ...store.games[id], hidden: true });
    myGames();
  });
}

function deleteButton(id) {
  return rowButton('Delete invite', async () => {
      if (!confirm('Delete this invite? The link will stop working.')) return;
      try {
        await api(`/${id}`, { token: store.games[id]?.token, method: 'DELETE' });
        store.drop(id);
      } catch (e) {
        if (e.status === 404) store.drop(id); // already gone
        else alert(e.message);
      }
      if (location.hash === '#/games') myGames();
  });
}

async function myGames() {
  const gen = reset();
  setTheme(activeTab);
  const container = el('div', { style: 'width:100%;display:flex;flex-direction:column;gap:8px' }, note('Loading…'));
  show(el('div', { className: 'lobby-title' }, 'My games'), container, button('Home', () => (location.hash = '#/'), 'secondary'), historyButton());
  const entries = Object.entries(store.games).filter(([, g]) => g.mode === 'lax' && !g.hidden).sort((a, b) => b[1].at - a[1].at);
  const loaded = await Promise.all(entries.map(async ([id, g]) => {
    try { return { id, v: await api(`/${id}`, { token: g.token }) }; }
    catch (e) { if (e.status === 404) store.drop(id); return null; }
  }));
  if (gen !== generation) return;
  container.replaceChildren();

  const groups = { 'Your turn': [], 'Waiting on them': [], Finished: [] };
  for (const item of loaded) {
    if (!item?.v.you) continue;
    const { id, v } = item;
    const them = v.players.find(p => !p.you)?.name;
    let group = 'Waiting on them';
    let detail = them ? 'Not finished yet' : 'Invite not accepted yet';
    if (v.complete) {
      group = 'Finished';
      store.record(id, v);
      const me = v.results.find(r => r.you);
      const other = v.results.find(r => !r.you);
      detail = `${me.score.toLocaleString()} to ${other.score.toLocaleString()}, ${me.score === other.score ? 'tie' : me.score > other.score ? 'you won' : 'you lost'}`;
    } else if (!v.you.done) {
      group = 'Your turn';
      detail = 'Tap to play';
    }
    if (!them) {
      const days = Math.max(1, Math.ceil((v.createdAt + INVITE_DAYS * 86400000 - v.now) / 86400000));
      detail += `, expires in ${days}d`;
    }
    const link = el('a', { className: 'row', href: `#/g/${id}` },
      el('span', {}, them ? `vs ${them}` : 'Open invite'),
      el('small', {}, `${gameName(v.game)} · ${detail} · ${new Date(v.createdAt).toLocaleDateString()}`));
    // Finished games can be cleared; invites nobody has joined can be deleted.
    const remove = v.complete ? clearButton(id) : v.players.length > 1 ? null : deleteButton(id);
    groups[group].push(remove ? el('div', { className: 'game-line' }, link, remove) : link);
  }
  for (const [title, rows] of Object.entries(groups)) {
    if (rows.length) container.append(el('p', { className: 'section-lbl' }, `${title} (${rows.length})`), ...rows);
  }
  if (!container.children.length) container.append(note('No games here. Start one from the home screen.'));
}

// ── history ──
async function historyScreen() {
  const gen = reset();
  setTheme(activeTab);
  const container = el('div', { style: 'width:100%;display:flex;flex-direction:column;gap:8px' }, note('Loading…'));
  show(el('div', { className: 'lobby-title' }, 'History'), container, button('Home', () => (location.hash = '#/'), 'secondary'));

  // Pick up games that finished while you were not looking.
  const known = store.history;
  await Promise.all(Object.entries(store.games).filter(([id]) => !known[id]).map(async ([id, g]) => {
    try {
      const v = await api(`/${id}`, { token: g.token });
      if (v.complete && v.you) store.record(id, v);
    } catch { /* gone or offline */ }
  }));
  if (gen !== generation) return;

  const games = Object.values(store.history).sort((a, b) => b.at - a.at);
  if (!games.length) return container.replaceChildren(note('No finished games yet.'));
  const mine = games.map(g => g.results.find(r => r.you));
  const wins = mine.filter((me, i) => me.rank === 1 && games[i].results.filter(r => r.rank === 1).length === 1).length;
  const best = {};
  games.forEach((g, i) => { const k = g.game ?? 'wordhunt'; best[k] = Math.max(best[k] ?? 0, mine[i].score); });
  container.replaceChildren(
    note(`${games.length} played · ${wins} won`),
    note(`Best: ${Object.entries(best).map(([k, s]) => `${gameName(k)} ${s.toLocaleString()}`).join(' · ')}`),
    ...games.map((g, i) => el('details', { className: 'past' },
      el('summary', { className: 'row' },
        el('span', {}, `${mine[i].score.toLocaleString()} pts`),
        el('small', {}, `${gameName(g.game)} · ${g.mode === 'rush' ? 'Time Rush' : 'Lax'} · ${mine[i].rank === 1 ? '1st' : ['2nd', '3rd', '4th'][mine[i].rank - 2]} of ${g.results.length} · ${new Date(g.at).toLocaleDateString()}`)),
      ...g.results.map(p => el('div', { className: 'row' }, el('span', {}, `${p.rank}. ${p.name}`), el('small', {}, p.score.toLocaleString()))),
      el('p', { className: 'section-lbl' }, 'Your words'),
      wordChips(mine[i].words, g.game))),
  );
}

// ── one game ──
async function openGame(id) {
  const gen = reset();
  const token = store.games[id]?.token;
  show(note('Loading…'));
  let v;
  try { v = await api(`/${id}`, { token }); }
  catch (e) { if (gen === generation) show(card(note(e.message), button('Home', () => (location.hash = '#/')))); return; }
  if (gen !== generation) return;
  setTheme(v.game);
  if (!v.you) return joinScreen(id, v);
  route(id, token, v, gen);
}

function route(id, token, v, gen) {
  if (v.complete) return results(v);
  if (v.mode === 'rush') {
    if (!v.started) return rushLobby(id, token, v, gen);
    return v.you.done ? waitForResults(id, token, gen) : countdown(id, token, v, gen);
  }
  if (v.you.done) return laxWaiting(id, token, v, gen);
  if (v.you.startsAt) return play(id, token, v, gen); // resumed mid-round
  laxReady(id, token, v, gen);
}

function joinScreen(id, v) {
  const error = el('p', { className: 'mono error' });
  if (v.full || (v.mode === 'rush' && v.started)) {
    return show(card(note(v.full ? 'That game is full.' : 'That game already started.'), button('Home', () => (location.hash = '#/'))));
  }
  const name = input('Your name', { value: store.name });
  const password = input('Room password', { type: 'password' });
  show(card(
    el('div', { className: 'lobby-title' }, v.mode === 'rush' ? 'Time Rush' : 'Lax'),
    note(v.mode === 'rush' ? `${gameName(v.game)} room ${id}, hosted by ${v.players[0].name}` : `${v.players[0].name} sent you a ${gameName(v.game)} puzzle`),
    name,
    v.mode === 'rush' && password,
    button('Join', act(error, async () => {
      store.name = name.value.trim();
      const { token } = await api(`/${id}/join`, { body: { name: name.value, password: password.value } });
      store.save(id, { token, mode: v.mode, at: Date.now() });
      openGame(id);
    })),
    error,
  ));
}

// Calls fn every `ms` until the screen changes. Network blips are retried.
function poll(gen, ms, fn) {
  const tick = async () => {
    try { await fn(); } catch { /* try again next tick */ }
    if (gen === generation) later(tick, ms);
  };
  later(tick, ms);
}

function rushLobby(id, token, first, gen) {
  const error = el('p', { className: 'mono error' });
  const list = el('div', { className: 'card' });
  const startButton = button('Start game', act(error, async () => {
    const v = await api(`/${id}/start`, { token, body: {} });
    if (gen === generation) { reset(); route(id, token, v, generation); }
  }));
  const update = v => {
    list.replaceChildren(...v.players.map(p => el('div', { className: 'row' }, el('span', {}, p.name), el('small', {}, p.you ? 'you' : 'ready'))));
    startButton.disabled = v.players.length < 2;
  };
  show(
    card(note('Room code'), el('div', { className: 'code' }, id), note('Share the link and tell them the password.'), copyButton('Copy invite link', gameLink(id))),
    el('p', { className: 'section-lbl' }, 'Players (up to 4)'),
    list,
    first.you.host ? startButton : note('Waiting for the host to start…'),
    error,
  );
  update(first);
  poll(gen, 1500, async () => {
    const v = await api(`/${id}`, { token });
    if (gen !== generation) return;
    if (v.started) { reset(); route(id, token, v, generation); } else update(v);
  });
}

// Counts down to the shared start, then fetches the board.
function countdown(id, token, v, gen) {
  const offset = v.now - Date.now();
  const left = () => v.you.startsAt - (Date.now() + offset);
  if (left() <= 0 && v.board) return play(id, token, v, gen);
  const big = el('div', { className: 'countdown' });
  show(note('Get ready'), big);
  const tick = async () => {
    if (gen !== generation) return;
    if (left() > 0) {
      big.textContent = Math.ceil(left() / 1000);
      return later(tick, Math.min(200, left()));
    }
    try {
      const fresh = await api(`/${id}`, { token });
      if (gen !== generation) return;
      if (fresh.board) return play(id, token, fresh, gen);
    } catch { /* retry */ }
    later(tick, 300);
  };
  tick();
}

function laxReady(id, token, v, gen) {
  const error = el('p', { className: 'mono error' });
  const them = v.players.find(p => !p.you)?.name;
  show(
    card(
      el('div', { className: 'lobby-title' }, 'Lax'),
      note(them ? `You vs ${them}. Scores show once you have both played.` : 'Play now, or send the link first. The letters stay hidden until you start.'),
      button(`Start my ${INFO[v.game].seconds} seconds`, act(error, async () => {
        const fresh = await api(`/${id}/start`, { token, body: {} });
        if (gen === generation) play(id, token, fresh, gen);
      })),
      !v.full && copyButton('Copy invite link', gameLink(id)),
      button('Back to my games', () => (location.hash = '#/games'), 'secondary'),
      error,
    ),
  );
}

function laxWaiting(id, token, v, gen) {
  const them = v.players.find(p => !p.you)?.name;
  show(card(
    el('div', { className: 'result-score' }, v.you.score.toLocaleString()),
    note(`${v.you.words.length} words. ${them ? `Waiting for ${them} to finish.` : 'Send the link to a friend.'}`),
    !v.full && copyButton('Copy invite link', gameLink(id)),
    button('Back to my games', () => (location.hash = '#/games')),
  ), el('p', { className: 'section-lbl' }, 'Your words'), wordChips(v.you.words, v.game));
  poll(gen, 10000, async () => {
    const fresh = await api(`/${id}`, { token });
    if (gen === generation && fresh.complete) { reset(); results(fresh); }
  });
}

// Only seen if someone's connection drops, or on reload just after time is up.
function waitForResults(id, token, gen) {
  show(el('div', { className: 'countdown' }, 'Time!'));
  poll(gen, 700, async () => {
    const v = await api(`/${id}`, { token });
    if (gen === generation && v.complete) { reset(); results(v); }
  });
}

// ── play ──
function play(id, token, v, gen) {
  const offset = v.now - Date.now();

  const game = v.game;
  const ui = INFO[game].ui; // undefined for Word Hunt, which is drawn here
  const board = ui ? [] : v.board;
  const found = new Set(v.you.words);
  let selected = [];
  let dragging = false;
  let over = false;

  const scoreEl = el('span', { className: 'score-val' });
  const timeEl = el('span', { className: 'score-val', id: 'timer-val' });
  const countEl = el('span', { className: 'score-val' });
  const pill = (val, label) => el('div', { className: 'score-pill' }, val, el('span', { className: 'score-lbl' }, label));
  const wordEl = el('span');
  const chips = el('div', { className: 'words-scroll' });
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.id = 'line-svg';
  const tiles = board.map((letter, i) => {
    const t = el('div', { className: 'tile' }, el('span', { className: 'tile-letter' }, letter));
    t.dataset.idx = i;
    return t;
  });
  const wrap = el('div', { className: 'board-wrap' }, svg, el('div', { className: 'grid' }, tiles));

  const area = el('div', { className: 'play-area' });
  show(
    el('div', { className: 'score-bar' }, pill(scoreEl, 'Score'), pill(timeEl, 'Time'), pill(countEl, 'Words')),
    ...(ui ? [area] : [el('div', { className: 'word-display' }, wordEl), wrap]),
    chips,
  );

  const addChip = w => chips.prepend(wordChip(w, game));
  const totals = () => {
    scoreEl.textContent = [...found].reduce((s, w) => s + scoreWord(w, game), 0).toLocaleString();
    countEl.textContent = found.size;
  };
  found.forEach(addChip);
  totals();

  const send = body => api(`/${id}/words`, { token, body });
  const pending = new Map(); // words the server is still checking
  let latest = '';

  function draw() {
    tiles.forEach((t, i) => t.classList.toggle('selected', selected.includes(i)));
    svg.replaceChildren();
    const base = wrap.getBoundingClientRect();
    const centre = i => {
      const r = tiles[i].getBoundingClientRect();
      return [r.left - base.left + r.width / 2, r.top - base.top + r.height / 2];
    };
    for (let k = 1; k < selected.length; k++) {
      const [x1, y1] = centre(selected[k - 1]);
      const [x2, y2] = centre(selected[k]);
      const line = document.createElementNS(svg.namespaceURI, 'line');
      for (const [a, val] of Object.entries({ x1, y1, x2, y2, stroke: '#e85555', 'stroke-width': 6, 'stroke-linecap': 'round', opacity: 0.9 })) line.setAttribute(a, val);
      svg.append(line);
    }
  }

  const current = () => selected.map(i => board[i]).join('');

  // Nearest tile under the pointer. The tighter radius lets diagonals pass cleanly.
  function tileAt(x, y) {
    let best = -1;
    let bestDistance = Infinity;
    tiles.forEach((t, i) => {
      const r = t.getBoundingClientRect();
      const d = Math.hypot(r.left + r.width / 2 - x, r.top + r.height / 2 - y);
      if (d < r.width * 0.45 && d < bestDistance) { best = i; bestDistance = d; }
    });
    return best;
  }

  function extend(i) {
    const last = selected[selected.length - 1];
    if (i === selected[selected.length - 2]) selected.pop(); // swiped backwards
    else if (!selected.includes(i)) {
      const near = last === undefined || (Math.abs((last >> 2) - (i >> 2)) <= 1 && Math.abs((last & 3) - (i & 3)) <= 1);
      if (near) selected.push(i);
    }
  }

  // Checking happens in the background, so the next swipe can start right away.
  async function check(w) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try { return (await send({ word: w })).valid; }
      catch { /* retry once */ }
    }
    return false;
  }

  // For the other games. Throws if the server cannot be reached, so the word can be retried.
  let controls = null;
  function submitFromGame(w) {
    if (over) return Promise.resolve(false);
    const result = send({ word: w }).catch(() => send({ word: w })).then(({ valid }) => {
      if (valid && gen === generation && !found.has(w)) {
        found.add(w);
        addChip(w);
        totals();
      }
      return valid;
    });
    pending.set(w, result.catch(() => false).finally(() => pending.delete(w)));
    return result;
  }
  if (ui) {
    controls = ui.mount(area, v.board, { submit: submitFromGame, found });
    leave = () => controls.lock();
  }

  function submitWord() {
    const w = current().toLowerCase();
    selected = [];
    draw();
    latest = w;
    if (w.length < 3 || found.has(w) || pending.has(w)) {
      wordEl.className = 'invalid';
      return;
    }
    wordEl.className = '';
    pending.set(w, check(w).then(valid => {
      pending.delete(w);
      if (gen !== generation) return;
      if (valid) {
        found.add(w);
        addChip(w);
        totals();
      }
      // Colour the big word only if the player has not moved on to another one.
      if (latest === w && !dragging && !over) wordEl.className = valid ? 'valid' : 'invalid';
    }));
  }

  wrap.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (over) return;
    wrap.setPointerCapture(e.pointerId);
    dragging = true;
    latest = '';
    const i = tileAt(e.clientX, e.clientY);
    selected = i >= 0 ? [i] : [];
    wordEl.className = '';
    wordEl.textContent = current();
    draw();
  });
  wrap.addEventListener('pointermove', e => {
    if (!dragging || over) return;
    const i = tileAt(e.clientX, e.clientY);
    if (i < 0 || i === selected[selected.length - 1]) return;
    extend(i);
    wordEl.textContent = current();
    draw();
  });
  wrap.addEventListener('pointerup', () => { if (dragging && !over) submitWord(); dragging = false; });
  wrap.addEventListener('pointercancel', () => { dragging = false; selected = []; draw(); });

  const tick = () => {
    if (gen !== generation) return;
    const left = v.you.endsAt - (Date.now() + offset);
    const seconds = Math.max(0, Math.ceil(left / 1000));
    timeEl.textContent = seconds;
    timeEl.classList.toggle('urgent', seconds <= 15);
    if (left > 0) return later(tick, 200);
    finish();
  };

  // Time is up: freeze the board, send the final list, go straight to the pedestals.
  async function finish() {
    over = true;
    controls?.lock();
    selected = [];
    if (!ui) draw();
    wordEl.className = '';
    wordEl.textContent = 'Time!';
    await Promise.race([Promise.all(pending.values()), new Promise(r => setTimeout(r, 2500))]);
    const settle = async done => {
      try {
        const fresh = done ? await send({ done: true }) : await api(`/${id}`, { token });
        if (gen !== generation) return;
        if (fresh.complete) { reset(); return results(fresh); }
        if (fresh.mode === 'lax' && fresh.you.done) { reset(); return laxWaiting(id, token, fresh, generation); }
        later(() => settle(!fresh.you.done), 600);
      } catch {
        if (gen === generation) later(() => settle(done), 1000);
      }
    };
    settle(true);
  }

  tick();
}

// ── results ──
function results(v) {
  const r = v.results;
  const id = location.hash.split('/').pop().toUpperCase();
  if (store.games[id]) store.record(id, v);
  const winners = r.filter(p => p.rank === 1);
  const heights = [150, 110, 80, 55];
  // Podium order: 2nd, 1st, 3rd, 4th
  const order = [r[1], r[0], r[2], r[3]].filter(Boolean);
  show(
    el('div', { className: 'winner-text' }, winners.length > 1 ? "It's a tie!" : winners[0].you ? 'You win!' : `${winners[0].name} wins!`),
    el('div', { className: 'pedestals' }, order.map(p => el('div', { className: `pedestal${p.you ? ' you' : ''}` },
      el('span', { className: 'who' }, p.name),
      el('span', { className: 'pts' }, p.score.toLocaleString()),
      el('div', { className: 'block', style: `height:${heights[p.rank - 1]}px` }, String(p.rank))))),
    ...[...r].sort((a, b) => b.you - a.you).flatMap(p => [
      el('p', { className: 'section-lbl' }, `${p.you ? 'You' : p.name}: ${p.words.length} words, ${p.score.toLocaleString()} points`),
      wordChips(p.words, v.game),
    ]),
    v.mode === 'lax' && button('My games', () => (location.hash = '#/games'), 'secondary'),
    button('Home', () => (location.hash = '#/')),
  );
}

function router() {
  const match = location.hash.match(/^#\/g\/([A-Za-z0-9]{5,12})$/);
  if (match) openGame(match[1].toUpperCase());
  else if (location.hash === '#/games') myGames();
  else if (location.hash === '#/history') historyScreen();
  else home();
}
window.addEventListener('hashchange', router);
router();
