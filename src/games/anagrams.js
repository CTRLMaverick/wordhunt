// Anagrams rules: six letters, make as many words as you can. Pure JS (Node and Worker).
// Dictionary lookups happen elsewhere; this module only knows about letters and points.
export const id = 'anagrams';
export const roundMs = 60_000;
export const minLength = 3;

const SIZE = 6;
const POINTS = { 3: 100, 4: 400, 5: 1200, 6: 2000 };

// Common 6-letter words. Every one is in the word list and hides 20 or more words of
// 3 to 5 letters (test/anagrams.test.js checks this).
export const SEEDS = `
abroad absent accent acting action actors admire advent afraid agents alerts alight almond alpine
anchor angels angler animal answer antler ardent argued armies arrest artist aspect aspire assert
atoned attire author baited bakers banter barely baring barons basted baster beards beasts belong
berate bestow binder birdie biters bitter blamed blazer bleats boards bolted bottle braids brains
braise brands breath bridle broken cabins cadets camels camper candle canoes canter carbon carets
carpet carton carved castle cellar center cheats chaser claims claret cleans clears closet coarse
coasts coined copies corner corset course craven crayon credit crimes crones cruise damsel danger
dancer daring dashed dealer deputy desert design detail dinner disarm diners divers domain drains
drapes dreams drivel earned earthy easily editor elbows embark enlist entail exists faired falter
faster father felons filter finder flames fliers floats flower forage forest former gained gaiter
gallop garnet gather gazers gender glares gleams glider gopher grader grains grapes grates gravel
grease groans groups hamlet handle harden hardly hasten haters healer heater herald hoarse homage
hornet hunter ignore impale impart inmate insect insert inside instep insure intake inward island
jailer kernel ladies lament lander laptop lasted lately latent lather leaped leased leasts lemons
lender lessen liters livers loafer loaned loiter longer looped lovers maiden mailed manors maples
marble margin marine market marten master matter meanly melody menial mentor metals meteor miners
minted mister modern monies mortal mother nailed nature nested nimble noises notice oldest opener
orange orphan paired palest palmer panels pantry parent parley parted pastor patrol paused pearls
pedals pencil pewter pirate planet plants please pliers plover poised polite ponder poster prance
prayed priest prints prison prowls pulses racket raised raisin ranger rashes rather ratios reason
recipe redial refine regain reigns relate relays relics relied resale resent resist resort retail
retain revamp reveal ripens rivals roamed rodent salute sander satire savior scared scarce second
secret sender senior serial sermon server setter shared shield simple skated sleigh slider sloped
smiled soared socket solder sonata sorted sparse spider spiral splint spoilt sporty sprain staged
stared starve stated steady stolen stoned strive strong tailor tangle target taster tender thread
threat tiered timber tinder tonsil toners tracer trader trails trains travel trends triple tuners
turned unseat untied update uptake urgent valets vapors varied velour verbal vested violet virtue
wander warder waster wealth weapon wither wonder yearns yeasts zealot
`.trim().split(/\s+/);

// mulberry32: small, deterministic, and fine with any 32-bit seed including 0.
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// { letters: ['T', 'S', ...] }: a seed word's letters, upper case, shuffled.
export function generate(seed) {
  const rng = makeRng(seed);
  const word = SEEDS[Math.floor(rng() * SEEDS.length)].toUpperCase();
  const letters = [...word];
  do {
    for (let i = SIZE - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [letters[i], letters[j]] = [letters[j], letters[i]];
    }
  } while (letters.join('') === word); // do not hand out the answer
  return { letters };
}

// Can this lower-case word be built from the letters, using each tile at most once?
export function fits(puzzle, word) {
  if (typeof word !== 'string' || !/^[a-z]+$/.test(word)) return false;
  const left = puzzle.letters.map(l => l.toLowerCase());
  return [...word].every(c => {
    const i = left.indexOf(c);
    if (i < 0) return false;
    left.splice(i, 1);
    return true;
  });
}

export const score = word => POINTS[word.length] ?? 0;
