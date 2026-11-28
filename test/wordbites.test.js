import test from 'node:test';
import assert from 'node:assert/strict';
import * as game from '../src/games/wordbites.js';
import { cellsOf, canPlace, findRuns, mount } from '../public/games/wordbites.js';

const seeds = Array.from({ length: 500 }, (_, i) => i * 7919);

test('contract constants and scores', () => {
  assert.equal(game.id, 'wordbites');
  assert.equal(game.roundMs, 80000);
  assert.equal(game.minLength, 3);
  assert.deepEqual([3, 4, 5, 6, 7, 8, 9].map(n => game.score('a'.repeat(n))), [100, 400, 800, 1400, 1800, 2200, 2600]);
  assert.equal(game.score('at'), 0);
});

test('generate is deterministic and JSON-safe', () => {
  for (const seed of [0, 1, 42, 0xffffffff]) {
    const puzzle = game.generate(seed);
    assert.deepEqual(game.generate(seed), puzzle);
    assert.deepEqual(JSON.parse(JSON.stringify(puzzle)), puzzle);
  }
  assert.notDeepEqual(game.generate(1), game.generate(2));
});

test('start layouts are in bounds, mixed, and nothing touches', () => {
  for (const seed of seeds) {
    const { cols, rows, pieces } = game.generate(seed);
    assert.deepEqual([cols, rows, pieces.length], [8, 9, 11]);
    assert.deepEqual(['single', 'h', 'v'].map(d => pieces.filter(p => p.dir === d).length), [5, 3, 3]);
    for (const p of pieces) assert.equal(p.letters.length, p.dir === 'single' ? 1 : 2);
    const letters = pieces.map(p => p.letters).join('');
    const vowels = [...letters].filter(c => 'AEIOU'.includes(c)).length;
    assert.ok(vowels >= 5 && vowels <= 9, `${letters} has ${vowels} vowels`);
    const cells = pieces.flatMap((p, i) => cellsOf(p).map(c => ({ ...c, i })));
    for (const a of cells) {
      assert.ok(a.col >= 0 && a.col < cols && a.row >= 0 && a.row < rows);
      for (const b of cells) {
        if (a.i !== b.i) assert.ok(Math.abs(a.col - b.col) + Math.abs(a.row - b.row) > 1, `seed ${seed} touches`);
      }
    }
  }
});

const puzzleOf = (...specs) => ({
  cols: 8,
  rows: 9,
  pieces: specs.map(s => {
    const [letters, dir = 'single'] = s.split(':');
    return { letters, dir, col: 0, row: 0 };
  }),
});

test('fits: pieces along the line give both letters, crossing pieces give one', () => {
  const across = puzzleOf('TH:h', 'E');
  assert.ok(game.fits(across, 'the'));
  assert.ok(!game.fits(across, 'het'), 'a horizontal piece cannot be reordered or split');
  const down = puzzleOf('TH:v', 'E');
  assert.ok(game.fits(down, 'the'));
  assert.ok(!game.fits(down, 'eht'));
  const mixed = puzzleOf('AB:h', 'CD:v', 'E');
  assert.ok(game.fits(mixed, 'abce'));
  assert.ok(game.fits(mixed, 'abde'));
  assert.ok(!game.fits(mixed, 'abcd'), 'the vertical piece gives only one letter across');
  assert.ok(game.fits(mixed, 'cde'), 'down: CD is whole');
  assert.ok(game.fits(mixed, 'cdb'), 'down: AB gives one letter');
});

test('fits: pieces are used once, and length is limited by the grid', () => {
  assert.ok(!game.fits(puzzleOf('A', 'B'), 'aba'));
  assert.ok(game.fits(puzzleOf('A', 'B', 'A'), 'aba'));
  const many = puzzleOf(...Array(10).fill('A'));
  assert.ok(game.fits(many, 'a'.repeat(9)), '9 fits down');
  assert.ok(!game.fits(many, 'a'.repeat(10)));
  assert.ok(!game.fits(many, ''));
  assert.ok(!game.fits(many, 'AAA'));
});

test('canPlace rejects overlaps and the edges', () => {
  const pieces = [{ letters: 'TH', dir: 'h', col: 0, row: 0 }, { letters: 'E', dir: 'single', col: 4, row: 4 }];
  assert.ok(canPlace(pieces, 0, 1, 0, 8, 9), 'may overlap its own old cells');
  assert.ok(!canPlace(pieces, 0, 3, 4, 8, 9));
  assert.ok(!canPlace(pieces, 0, 7, 0, 8, 9));
  assert.ok(!canPlace(pieces, 0, -1, 0, 8, 9));
  assert.ok(!canPlace(pieces, 1, 4, 9, 8, 9));
});

test('findRuns reports sub-runs through the moved piece, across and down', () => {
  const p = (letters, col, row, dir = 'single') => ({ letters, dir, col, row });
  const pieces = [p('C', 0, 0), p('A', 1, 0), p('T', 2, 0), p('S', 3, 0), p('R', 1, 1), p('T', 1, 2)];
  const words = i => findRuns(pieces, i).map(r => r.word).sort();
  assert.deepEqual(words(0), ['cat', 'cats']);
  assert.deepEqual(words(1), ['art', 'ats', 'cat', 'cats']);
  assert.deepEqual(words(5), ['art']);
});

test('findRuns never cuts a piece lying along the line, and its words all fit', () => {
  const puzzle = {
    cols: 8,
    rows: 9,
    pieces: [{ letters: 'TH', dir: 'h', col: 0, row: 0 }, { letters: 'E', dir: 'single', col: 2, row: 0 }, { letters: 'NA', dir: 'v', col: 3, row: 0 }],
  };
  const words = findRuns(puzzle.pieces, 1).map(r => r.word).sort();
  assert.deepEqual(words, ['the', 'then']);
  for (const word of words) assert.ok(game.fits(puzzle, word));
});

// Just enough of a DOM to drive mount() without a browser. The field is 320 x 360, so cells are 40px.
function fakeDocument() {
  const make = () => {
    const node = {
      className: '', textContent: '', hidden: false, style: {}, children: [], handlers: {},
      classList: {
        add: c => { node.className += ` ${c}`; },
        remove: c => { node.className = node.className.split(' ').filter(x => x !== c).join(' '); },
      },
      append: (...kids) => node.children.push(...kids),
      addEventListener: (type, fn) => { node.handlers[type] = fn; },
      setPointerCapture() {},
      getBoundingClientRect: () => ({
        left: (parseFloat(node.style.left) || 0) * 3.2,
        top: (parseFloat(node.style.top) || 0) * 3.6,
        width: 320,
        height: 360,
      }),
    };
    return node;
  };
  return { createElement: make };
}

function setup(t, answer) {
  globalThis.document = fakeDocument();
  t.after(() => delete globalThis.document);
  const root = document.createElement('div');
  const puzzle = {
    cols: 8,
    rows: 9,
    pieces: [{ letters: 'C', dir: 'single', col: 0, row: 0 }, { letters: 'A', dir: 'single', col: 1, row: 0 }, { letters: 'T', dir: 'single', col: 5, row: 5 }],
  };
  const original = structuredClone(puzzle);
  const submitted = [];
  const found = new Set();
  const ui = mount(root, puzzle, {
    found,
    submit: async word => {
      submitted.push(word);
      const ok = await answer(word);
      if (ok) found.add(word);
      return ok;
    },
  });
  const board = root.children[0];
  const [, ...nodes] = board.children[0].children; // first child is the ghost
  const move = (i, col, row) => {
    const at = { pointerId: 1, preventDefault() {}, clientX: parseFloat(nodes[i].style.left) * 3.2 + 5, clientY: parseFloat(nodes[i].style.top) * 3.6 + 5 };
    nodes[i].handlers.pointerdown(at);
    const to = { ...at, clientX: col * 40 + 5, clientY: row * 40 + 5 };
    board.handlers.pointermove(to);
    board.handlers.pointerup(to);
  };
  const cell = i => [Math.round(parseFloat(nodes[i].style.left) / 12.5), Math.round(parseFloat(nodes[i].style.top) / (100 / 9))];
  const lit = i => nodes[i].children[0].children[0].className.includes('bites-hit');
  return { ui, board, nodes, move, cell, lit, submitted, puzzle, original };
}

const settle = () => new Promise(r => setImmediate(r));

test('mount: snaps, returns bad drops, submits and highlights', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const s = setup(t, async () => true);
  s.move(2, 1.2, 0.1); // snaps onto A
  assert.deepEqual(s.cell(2), [5, 5]);
  s.move(2, 7.8, 0); // off the grid
  assert.deepEqual(s.cell(2), [5, 5]);
  s.move(2, 2.3, -0.3);
  assert.deepEqual(s.cell(2), [2, 0]);
  await settle();
  assert.deepEqual(s.submitted, ['cat']);
  assert.ok(s.lit(0) && s.lit(1) && s.lit(2));
  t.mock.timers.tick(1000);
  assert.ok(!s.lit(0));
  assert.deepEqual(s.puzzle, s.original, 'the puzzle passed in is not changed');
});

test('mount: dragging carries on while a word is pending, and rejects are remembered', async t => {
  let reply;
  const s = setup(t, () => new Promise(r => { reply = r; }));
  s.move(2, 2, 0);
  s.move(2, 4, 4); // still waiting on "cat"
  assert.deepEqual(s.cell(2), [4, 4]);
  s.move(2, 2, 0);
  assert.deepEqual(s.submitted, ['cat'], 'not sent twice while pending');
  reply(false);
  await settle();
  s.move(2, 4, 4);
  s.move(2, 2, 0);
  assert.deepEqual(s.submitted, ['cat'], 'not resent after a rejection');
});

test('mount: lock stops input and returns a piece held at time up', t => {
  const s = setup(t, async () => true);
  s.nodes[2].handlers.pointerdown({ pointerId: 1, preventDefault() {}, clientX: 205, clientY: 205 });
  s.board.handlers.pointermove({ pointerId: 1, clientX: 85, clientY: 5 });
  s.ui.lock();
  assert.deepEqual(s.cell(2), [5, 5]);
  s.move(2, 2, 0);
  assert.deepEqual(s.cell(2), [5, 5]);
  assert.deepEqual(s.submitted, []);
});
