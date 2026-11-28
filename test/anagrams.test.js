import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SEEDS, fits, generate, id, minLength, roundMs, score } from '../src/games/anagrams.js';

const words = readFileSync(new URL('../src/words.txt', import.meta.url), 'utf8').split(/\r?\n/);
const dictionary = new Set(words);
const playable = words.filter(w => w.length >= 3 && w.length <= 6);
const solve = puzzle => playable.filter(w => fits(puzzle, w));
const puzzleOf = word => ({ letters: [...word.toUpperCase()] });
const sorted = word => [...word.toLowerCase()].sort().join('');

test('constants', () => {
  assert.equal(id, 'anagrams');
  assert.equal(roundMs, 60_000);
  assert.equal(minLength, 3);
});

test('the same seed gives the same JSON-safe puzzle', () => {
  for (const seed of [0, 1, 2, 12345, 0xffffffff]) {
    const puzzle = generate(seed);
    assert.deepEqual(generate(seed), puzzle);
    assert.deepEqual(JSON.parse(JSON.stringify(puzzle)), puzzle);
    assert.equal(puzzle.letters.length, 6);
    assert.ok(puzzle.letters.every(l => /^[A-Z]$/.test(l)));
  }
  const distinct = new Set(Array.from({ length: 200 }, (_, i) => generate(i + 1).letters.join('')));
  assert.ok(distinct.size > 100, `only ${distinct.size} different puzzles`);
});

test('every seed word is a real 6-letter word with plenty hidden inside', () => {
  assert.ok(SEEDS.length >= 200);
  assert.equal(new Set(SEEDS).size, SEEDS.length, 'no repeats');
  for (const seed of SEEDS) {
    assert.equal(seed.length, 6, seed);
    assert.ok(dictionary.has(seed), `${seed} is not in the word list`);
    const shorter = solve(puzzleOf(seed)).filter(w => w.length < 6);
    assert.ok(shorter.length >= 20, `${seed} only hides ${shorter.length} shorter words`);
  }
});

test('generated puzzles are solvable and do not spell out their seed word', () => {
  for (let seed = 0; seed < 300; seed++) {
    const puzzle = generate(seed);
    const key = sorted(puzzle.letters.join(''));
    const sources = SEEDS.filter(w => sorted(w) === key);
    assert.ok(sources.length, 'letters come from a seed word');
    const answers = solve(puzzle);
    assert.ok(answers.some(w => w.length === 6), puzzle.letters.join(''));
    assert.ok(answers.filter(w => w.length < 6).length >= 20, puzzle.letters.join(''));
    if (sources.length === 1) assert.notEqual(puzzle.letters.join(''), sources[0].toUpperCase());
  }
});

test('fits uses each tile at most once', () => {
  const puzzle = puzzleOf('letter');
  for (const w of ['let', 'tee', 'ret', 'letter']) assert.ok(fits(puzzle, w), w);
  for (const w of ['tell', 'eee', 'cat', 'letters']) assert.ok(!fits(puzzle, w), w);
});

test('fits rejects anything that is not a lower-case word, and changes nothing', () => {
  const puzzle = puzzleOf('garden');
  for (const bad of ['', 'RED', 're d', 're-d', null, undefined, 7]) assert.equal(fits(puzzle, bad), false, String(bad));
  assert.ok(fits(puzzle, 'red'));
  assert.deepEqual(puzzle, puzzleOf('garden'));
});

test('scoring by length', () => {
  assert.deepEqual(['ab', 'abc', 'abcd', 'abcde', 'abcdef', 'abcdefg'].map(score), [0, 100, 400, 1200, 2000, 0]);
});
