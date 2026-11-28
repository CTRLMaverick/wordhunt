// Word Bites play area: drag the pieces around to spell words across or down.
// Nothing here touches the DOM until mount() is called, so the helpers can be tested in Node.

const MIN_LENGTH = 3;
const HIGHLIGHT_MS = 900;

// The cells a piece covers when its left or top cell is at col, row.
export function cellsOf(piece, col = piece.col, row = piece.row) {
  return [...piece.letters].map((letter, k) => ({
    letter,
    col: col + (piece.dir === 'h' ? k : 0),
    row: row + (piece.dir === 'v' ? k : 0),
  }));
}

// Is pieces[index] allowed at col, row: inside the grid and not on top of another piece?
export function canPlace(pieces, index, col, row, cols, rows) {
  const taken = new Set(pieces.flatMap((p, i) => (i === index ? [] : cellsOf(p).map(c => `${c.col},${c.row}`))));
  return cellsOf(pieces[index], col, row).every(c =>
    c.col >= 0 && c.col < cols && c.row >= 0 && c.row < rows && !taken.has(`${c.col},${c.row}`));
}

// Every string of 3+ adjacent letters, across or down, that uses a letter of the moved piece.
// A piece lying along the line is never cut in half, matching the server's rule.
// Returns [{ word, cells: [{ piece, k }] }], one entry per different word.
export function findRuns(pieces, moved) {
  const grid = new Map();
  pieces.forEach((p, piece) => cellsOf(p).forEach((c, k) => grid.set(`${c.col},${c.row}`, { piece, k, letter: c.letter })));
  const out = new Map();

  for (const [axis, dc, dr] of [['h', 1, 0], ['v', 0, 1]]) {
    const at = (c, n) => grid.get(`${c.col + n * dc},${c.row + n * dr}`);
    const split = (cell, step) => pieces[cell.piece].dir === axis && cell.k + step >= 0 && cell.k + step <= 1;
    for (const origin of cellsOf(pieces[moved])) {
      let from = 0;
      let to = 0;
      while (at(origin, from - 1)) from--;
      while (at(origin, to + 1)) to++;
      for (let a = from; a <= 0; a++) {
        for (let b = Math.max(0, a + MIN_LENGTH - 1); b <= to; b++) {
          if (split(at(origin, a), -1) || split(at(origin, b), 1)) continue;
          const cells = [];
          for (let n = a; n <= b; n++) cells.push(at(origin, n));
          const word = cells.map(c => c.letter).join('').toLowerCase();
          if (!out.has(word)) out.set(word, { word, cells: cells.map(({ piece, k }) => ({ piece, k })) });
        }
      }
    }
  }
  return [...out.values()];
}

function div(className) {
  const node = document.createElement('div');
  node.className = className;
  return node;
}

export function mount(root, puzzle, { submit, found }) {
  const { cols, rows } = puzzle;
  const pieces = puzzle.pieces.map(p => ({ ...p }));
  const rejected = new Set();
  const pending = new Set();
  let drag = null;
  let locked = false;

  const board = div('bites-board');
  const field = div('bites-field');
  const ghost = div('bites-ghost');
  ghost.hidden = true;
  field.append(ghost);

  const place = (node, piece, col, row) => {
    node.style.left = `${(col / cols) * 100}%`;
    node.style.top = `${(row / rows) * 100}%`;
    node.style.width = `${((piece.dir === 'h' ? 2 : 1) / cols) * 100}%`;
    node.style.height = `${((piece.dir === 'v' ? 2 : 1) / rows) * 100}%`;
  };

  const views = pieces.map((piece, index) => {
    const node = div(`bites-piece bites-${piece.dir}`);
    const face = div('bites-face');
    const letters = [...piece.letters].map(letter => {
      const span = div('bites-letter');
      span.textContent = letter.toUpperCase();
      face.append(span);
      return span;
    });
    node.append(face);
    place(node, piece, piece.col, piece.row);
    node.addEventListener('pointerdown', e => grab(e, index));
    field.append(node);
    return { node, letters, timers: [] };
  });

  board.append(field);
  root.append(board);

  // The highlight is on the letters themselves, so it follows a piece that has moved on.
  function highlight(cells) {
    for (const { piece, k } of cells) {
      const { letters, timers } = views[piece];
      clearTimeout(timers[k]);
      letters[k].classList.add('bites-hit');
      timers[k] = setTimeout(() => letters[k].classList.remove('bites-hit'), HIGHLIGHT_MS);
    }
  }

  // Not awaited by the caller: dragging carries on while the word is checked.
  async function send({ word, cells }) {
    if (found.has(word) || rejected.has(word) || pending.has(word)) return;
    pending.add(word);
    try {
      if (await submit(word)) highlight(cells);
      else rejected.add(word);
    } catch { /* not judged, so it can be tried again */ }
    pending.delete(word);
  }

  // Where the dragged piece is now, and the nearest grid position to that.
  function target(e) {
    const box = field.getBoundingClientRect();
    const col = (e.clientX - box.left - drag.dx) / (box.width / cols);
    const row = (e.clientY - box.top - drag.dy) / (box.height / rows);
    const snapped = { col: Math.round(col), row: Math.round(row) };
    return { col, row, snapped, free: canPlace(pieces, drag.index, snapped.col, snapped.row, cols, rows) };
  }

  function grab(e, index) {
    e.preventDefault();
    if (locked || drag) return;
    const { node } = views[index];
    const box = node.getBoundingClientRect();
    drag = { index, pointer: e.pointerId, dx: e.clientX - box.left, dy: e.clientY - box.top };
    board.setPointerCapture(e.pointerId);
    node.classList.add('bites-dragging');
  }

  // Ends the drag and puts the piece wherever pieces[] says it is.
  function release() {
    const { index } = drag;
    drag = null;
    ghost.hidden = true;
    views[index].node.classList.remove('bites-dragging');
    place(views[index].node, pieces[index], pieces[index].col, pieces[index].row);
  }

  board.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.pointer) return;
    const { col, row, snapped, free } = target(e);
    const piece = pieces[drag.index];
    place(views[drag.index].node, piece, col, row);
    ghost.hidden = !free;
    if (free) place(ghost, piece, snapped.col, snapped.row);
  });

  board.addEventListener('pointerup', e => {
    if (!drag || e.pointerId !== drag.pointer) return;
    const { index } = drag;
    const piece = pieces[index];
    const { snapped, free } = target(e);
    const moved = free && (snapped.col !== piece.col || snapped.row !== piece.row);
    if (moved) Object.assign(piece, snapped);
    release();
    if (moved) findRuns(pieces, index).forEach(send);
  });

  board.addEventListener('pointercancel', e => {
    if (drag && e.pointerId === drag.pointer) release();
  });

  return {
    lock() {
      locked = true;
      if (drag) release();
      board.classList.add('bites-locked');
    },
  };
}
