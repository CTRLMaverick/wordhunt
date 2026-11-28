# Daily mode (scoped, not built)

**What it is:** one board per day for everyone, one attempt each, a high-score list.

## Decisions needed
| Question | Suggested |
|---|---|
| When does the day roll over? | Midnight Eastern |
| Who can see the list? | Anyone with the site |
| Names | Free text, 20 characters, you can delete entries |
| History | Today and yesterday; add all-time bests later |

## How it fits the current code
- Add a `daily` mode: game id is the date, players are not capped, no password.
- Reuse the Lax clock (each player starts when ready).
- The board seed must include a server secret, so tomorrow's board can't be computed from the public code.
- Store one entry per player plus a sorted top 50. Today's single `state` record would get too big with many players.
- Show your rank and the top 50 after you finish. Hide others' words until the next day.

## Limits to accept
- Without accounts, "one attempt" is per browser. A private window gets another try.
- The server checks words and the clock, but cannot stop someone using a solver.

## Order of work
1. Daily board and one-attempt play
2. Leaderboard screen
3. Name moderation (a delete-entry command for you)
4. Streaks and all-time bests, if people come back
