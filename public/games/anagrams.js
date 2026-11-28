// Anagrams play area: letter slots on top, wooden letter tiles below.
// The shell draws score, timer, word count and the list of found words.
const SIZE = 6;
const MIN_LENGTH = 3;

function el(tag, className, text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

// Reacts on press, so fast typing on a phone never waits for the click.
// A click with detail 0 comes from a keyboard or screen reader, not a pointer.
function press(node, fn) {
  node.type = 'button';
  node.addEventListener('pointerdown', e => {
    if (e.button) return;
    e.preventDefault();
    fn();
  });
  node.addEventListener('click', e => { if (e.detail === 0) fn(); });
}

export function mount(root, puzzle, { submit, found }) {
  const letters = puzzle.letters.map(l => l.toUpperCase());
  const order = letters.map((_, i) => i); // which tile sits in each lower position
  let picked = [];                        // tile numbers, in the order they were moved up
  let over = false;
  let sent = 0;                           // only the newest submission may change the message
  const pending = new Set();              // words still being checked
  const accepted = new Set();

  const play = el('div', 'ana-play');
  const message = el('div', 'ana-message');
  message.setAttribute('role', 'status');

  const slots = Array.from({ length: SIZE }, (_, i) => {
    const slot = el('button', 'ana-slot');
    press(slot, () => {
      if (over || i >= picked.length) return;
      picked.splice(i, 1);
      say('');
      render();
    });
    return slot;
  });

  const tiles = Array.from({ length: SIZE }, (_, position) => {
    const tile = el('button', 'ana-tile');
    press(tile, () => pick(order[position]));
    return tile;
  });

  const shuffleButton = el('button', 'btn btn-secondary ana-shuffle', 'Shuffle');
  const enterButton = el('button', 'btn btn-primary ana-enter', 'Enter');
  press(shuffleButton, shuffle);
  press(enterButton, enter);

  const row = (className, kids) => {
    const node = el('div', className);
    node.append(...kids);
    return node;
  };
  play.append(
    message,
    row('ana-row ana-slots', slots),
    row('ana-row ana-tiles', tiles),
    row('ana-actions', [shuffleButton, enterButton]),
  );

  function say(text, kind = '') {
    message.textContent = text;
    message.className = `ana-message${kind ? ` ana-${kind}` : ''}`;
  }

  function render() {
    slots.forEach((slot, i) => {
      const letter = i < picked.length ? letters[picked[i]] : '';
      slot.textContent = letter;
      slot.classList.toggle('ana-filled', letter !== '');
      slot.setAttribute('aria-label', letter ? `Remove ${letter}` : 'Empty slot');
      slot.disabled = over || !letter;
    });
    tiles.forEach((tile, position) => {
      const used = picked.includes(order[position]);
      const letter = letters[order[position]];
      tile.textContent = used ? '' : letter;
      tile.classList.toggle('ana-used', used);
      tile.setAttribute('aria-label', used ? 'Used letter' : letter);
      tile.disabled = over || used;
    });
    enterButton.classList.toggle('ana-short', picked.length < MIN_LENGTH);
    shuffleButton.disabled = over;
    enterButton.disabled = over;
  }

  function pick(tile) {
    if (over || picked.includes(tile)) return;
    picked.push(tile);
    say('');
    render();
  }

  function backspace() {
    if (over || !picked.length) return;
    picked.pop();
    say('');
    render();
  }

  function shuffle() {
    if (over) return;
    const spelled = () => order.map(i => letters[i]).join('');
    const before = spelled();
    // Try again if nothing visibly moved (bounded, in case every letter is the same).
    for (let attempt = 0; attempt < 10 && spelled() === before; attempt++) {
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
    }
    render();
  }

  // The check runs in the background, so the next word can be started right away.
  function enter() {
    if (over || !picked.length) return;
    const word = picked.map(i => letters[i]).join('').toLowerCase();
    const shown = word.toUpperCase();
    // Too short: keep the letters up so the player can carry on.
    if (word.length < MIN_LENGTH) return say(`${MIN_LENGTH} letters or more`, 'invalid');
    picked = [];
    render();
    if (found.has(word) || accepted.has(word)) return say(`${shown}: already found`, 'invalid');
    if (pending.has(word)) return say(`${shown}: still checking`);

    const turn = ++sent;
    pending.add(word);
    say(`${shown}…`);
    const settle = ok => {
      pending.delete(word);
      if (ok) accepted.add(word);
      // Leave the message alone if the player has sent another word or run out of time.
      if (turn !== sent || over) return;
      say(ok ? `${shown} ✓` : `${shown} ✗`, ok ? 'valid' : 'invalid');
    };
    new Promise(resolve => resolve(submit(word))).then(settle, () => settle(false));
  }

  function onKey(e) {
    if (!play.isConnected) return unlisten(); // the screen changed under us
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target?.closest?.('input, textarea, select, [contenteditable]')) return;
    // A button reached with Tab keeps its normal Enter and Space behaviour.
    if ((e.key === 'Enter' || e.key === ' ') && play.contains(e.target)) return;

    if (e.key === 'Enter') {
      e.preventDefault();
      if (!e.repeat) enter();
    } else if (e.key === 'Backspace') {
      e.preventDefault();
      backspace();
    } else if (/^[a-z]$/i.test(e.key)) {
      const letter = e.key.toUpperCase();
      const tile = order.find(i => letters[i] === letter && !picked.includes(i));
      if (tile === undefined) return;
      e.preventDefault();
      pick(tile);
    }
  }

  function unlisten() { window.removeEventListener('keydown', onKey); }
  window.addEventListener('keydown', onKey);

  root.append(play);
  render();

  return {
    lock() {
      if (over) return;
      over = true;
      unlisten();
      picked = [];
      play.classList.add('ana-locked');
      say('Time!');
      render();
    },
  };
}
