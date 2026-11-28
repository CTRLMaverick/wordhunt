# wordhunt

Three games on tabs (Word Hunt 90 s, Anagrams 60 s, Word Bites 80 s), each with its own colour.
Two modes for each:
- **Time Rush:** password room, up to 4 players, shared start, pedestals when time runs out.
- **Lax:** send a link, each player plays the same board on their own time. Tracked under "My games".

Runs on Cloudflare Workers with one Durable Object per game. Games are deleted after 30 days without activity, and Lax invites nobody joins after 7 days.
History is kept in the player's browser.

    npm install
    npm run dev          # http://127.0.0.1:8787
    npm test             # rules
    node test/e2e.js     # both modes against the dev server (about 100 s)
    npm run deploy       # needs `npx wrangler login` first

Words are checked with Merriam-Webster (Collegiate, then School). If it doesn't answer, the
built-in ENABLE list (public domain) decides. The keys are server secrets:

    # local: a .dev.vars file (ignored by git) with MW_COLLEGIATE=... and MW_SCHOOL=...
    npx wrangler secret put MW_COLLEGIATE
    npx wrangler secret put MW_SCHOOL
 The root `index.html` is the old single-page version.
Daily mode plan: DAILY.md.
