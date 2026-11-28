// Merriam-Webster lookups. Runs on the server only, so the keys never reach a browser.
const API = 'https://www.dictionaryapi.com/api/v3/references';
const NOT_PLAYABLE = /abbreviation|symbol|name|trademark|prefix|suffix|combining form/i;

// An entry must list this exact lowercase spelling, which rules out proper nouns
// and "closest match" entries for some other word.
export const isEntryFor = (data, word) => Array.isArray(data) && data.some(entry =>
  typeof entry === 'object' && !NOT_PLAYABLE.test(entry.fl ?? '') && Boolean(entry.meta?.stems?.includes(word)));

async function query(book, key, word, fetcher) {
  if (!key) return null;
  try {
    const url = `${API}/${book}/json/${encodeURIComponent(word)}?key=${key}`;
    const res = await fetcher(url, { signal: AbortSignal.timeout(1200) });
    if (!res.ok) return null;
    return isEntryFor(await res.json(), word);
  } catch {
    return null; // offline, slow, over quota or bad key
  }
}

// Collegiate first; School only if Collegiate gave no answer. null = neither answered.
export async function lookup(word, env, fetcher = (...args) => fetch(...args)) {
  return await query('collegiate', env.MW_COLLEGIATE, word, fetcher)
    ?? await query('sd4', env.MW_SCHOOL, word, fetcher);
}
