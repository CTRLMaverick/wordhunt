// Word Bites rules. Pure module: runs in Node and in the Worker.
export const id = 'wordbites';
export const roundMs = 80_000;
export const minLength = 3;

const COLS = 8;
const ROWS = 9;
const POINTS = [0, 0, 0, 100, 400, 800, 1400, 1800, 2200, 2600];

// Letters are drawn from these bags; repeats make a letter or pair more likely.
const VOWELS = 'AAAEEEEIIOOU';
const CONSONANTS = 'BCCDDFGGHKLLLMMNNNPPRRRSSSSTTTWY';
const VOWEL_PAIRS = [
  'ER', 'ER', 'IN', 'IN', 'AN', 'AT', 'AT', 'ON', 'EN', 'AR', 'AR', 'OR', 'RE', 'RE', 'ST', 'LE',
  'ES', 'ED', 'AL', 'IT', 'IS', 'LA', 'TE', 'TA', 'LI', 'RO', 'DE', 'SE', 'OU', 'EA',
].filter(p => /[AEIOU]/.test(p));
const CONSONANT_PAIRS = ['TH', 'ST', 'ST', 'CH', 'SH', 'TR', 'ND', 'NG', 'CK', 'PL', 'BR', 'NT', 'SP', 'CR'];

// mulberry32: small, seedable, and fine with a seed of 0.
function makeRng(seed) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = n => Math.floor(next() * n);
  return { int, pick: a => a[int(a.length)] };
}

const shuffle = (rng, a) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// Draws `count` different entries from a bag.
function draw(rng, bag, count) {
  const out = new Set();
  while (out.size < count) out.add(rng.pick(bag));
  return [...out];
}

// 11 pieces, 17 letters, 6 of them vowels: 5 singles, 3 across, 3 down.
function makePieces(rng) {
  const singles = [...draw(rng, VOWELS, 2), ...draw(rng, CONSONANTS, 3)];
  const pairs = shuffle(rng, [...draw(rng, VOWEL_PAIRS, 4), ...draw(rng, CONSONANT_PAIRS, 2)]);
  return [
    ...pairs.map((letters, i) => ({ letters, dir: i < 3 ? 'h' : 'v' })),
    ...singles.map(letters => ({ letters, dir: 'single' })),
  ];
}

// Random start cells where no two pieces share an edge, so nothing starts out spelling.
function place(rng, pieces) {
  for (;;) {
    const blocked = new Set(); // occupied cells and their edge neighbours
    const placed = [];
    for (const piece of pieces) {
      const dc = piece.dir === 'h' ? 1 : 0;
      const dr = piece.dir === 'v' ? 1 : 0;
      const open = [];
      for (let row = 0; row + dr < ROWS; row++) {
        for (let col = 0; col + dc < COLS; col++) {
          if (!blocked.has(row * COLS + col) && !blocked.has((row + dr) * COLS + col + dc)) open.push({ col, row });
        }
      }
      if (!open.length) break;
      const { col, row } = rng.pick(open);
      for (let k = 0; k < piece.letters.length; k++) {
        const c = col + k * dc;
        const r = row + k * dr;
        for (const [x, y] of [[c, r], [c - 1, r], [c + 1, r], [c, r - 1], [c, r + 1]]) {
          if (x >= 0 && x < COLS && y >= 0 && y < ROWS) blocked.add(y * COLS + x);
        }
      }
      placed.push({ ...piece, col, row });
    }
    if (placed.length === pieces.length) return placed;
  }
}

// Letters are uppercase. col/row is the left or top cell of a piece.
export function generate(seed) {
  const rng = makeRng(seed);
  return { cols: COLS, rows: ROWS, pieces: place(rng, makePieces(rng)) };
}

// Can distinct pieces spell `word` along one line running in direction `axis`?
function spells(pieces, word, axis) {
  const used = new Array(pieces.length).fill(false);
  const walk = at => {
    if (at === word.length) return true;
    return pieces.some((piece, i) => {
      if (used[i]) return false;
      const letters = piece.letters.toLowerCase();
      // A piece lying along the word gives all its letters; otherwise any one of them.
      const options = piece.dir === axis ? [letters] : [...letters];
      used[i] = true;
      const ok = options.some(part => word.startsWith(part, at) && walk(at + part.length));
      used[i] = false;
      return ok;
    });
  };
  return walk(0);
}

export function fits(puzzle, word) {
  if (typeof word !== 'string' || !/^[a-z]+$/.test(word)) return false;
  return (word.length <= puzzle.cols && spells(puzzle.pieces, word, 'h'))
    || (word.length <= puzzle.rows && spells(puzzle.pieces, word, 'v'));
}

export const score = word => (word.length < minLength ? 0 : POINTS[Math.min(word.length, POINTS.length - 1)]);
