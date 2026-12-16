# Features to add

Researched 2026-12-02. Comparables are current top performers in this genre. Ranks and player counts appear only when a page opened for this note stated them.

## Comparables

- **Zynga Poker** (Zynga) — Google Play listing updated 18 November 2026. The page states 50M+ downloads, 4.0 stars from 2.72M reviews, and “#5 top grossing card”. Page: https://play.google.com/store/apps/details?id=com.zynga.livepoker&hl=en
  Advertises: Texas Hold’em, pot-limit Omaha with four hole cards, sit & go, 5-handed and 9-handed tables, play-chip leagues, weekend bomb pots, games with friends.
- **Governor of Poker 3** (Playtika) — Steam page. The short description says it competes live with thousands of poker players. English reviews on the page are Mixed, 63% of 6,534. No concurrent-player chart was opened. Page: https://store.steampowered.com/app/436150/Governor_of_Poker_3/
  Advertises: no-limit and pot-limit, cash games, sit & go, heads-up, push-or-fold, a starting-hand chart.
- **PokerStars play-money schedule** (PokerStars) — the schedule that loaded for the play-money lobby. The page calls this the biggest play-money tournament pool, which is the site’s own claim, not an independent chart. Page: https://www.pokerstars-04.com/poker/tournaments/play-money-schedule/
  Advertises: play-money majors, daily bigs, hot turbos, heads-up, 3-handed, 4-handed, 8-handed, Win the Button, Bubble Rush, Knockout, Bounty Builders.

## Already in this game

- Fixed-limit, no-limit, pot-limit Hold’em and pot-limit Omaha, one human and one to eight AI seats, play-money chips.
- Learn, a 40-stage journey, a shared daily, practice with undo and hints, and short challenges.
- A replay envelope, lifetime stats, and a ranked daily or challenge chip score.
- Practice options: heads-up to nine-handed, Win the Button, bomb pots, push or fold, sit & go, knockout bounties, a starting-hand chart, and scheduled one-table tournaments. No human tables.

## Add

## Blocked

- **Human tables.** Advertised by Zynga Poker and Governor of Poker 3. People sit the same fixed-limit, no-limit, or pot-limit game with play-money chips. Not already present: every opponent is AI.
  Blocked: the StarHermit engine supports it (an authoritative `server=` script plus the platform's realtime rooms and games socket), but it needs the platform's live games service, signed-in accounts, and at least one other human to verify. The offscreen, guest-only play scripts and browser runs here cannot sign in or join a room, so the client lobby, the session script and reconnect handling could not be tested. The old `server.js` rooms are not wired to the engine client.
