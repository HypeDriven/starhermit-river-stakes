// River Stakes — the play-money tournament schedule. Events start on a UTC clock; everyone who joins an
// event plays the same deal (the seed comes from the event and its start). Registration is open for
// five minutes after the start.

export const LATE_REG_MS = 5 * 60 * 1000;

/** The recurring events. `periodMin` apart from `offsetMin` after 00:00 UTC; the field is one table of `seats`. */
export const TOURNAMENTS = [
  { id: 'turbo', name: 'Hot turbo', periodMin: 15, offsetMin: 0, seats: 6, levelHands: 3, bounty: false },
  { id: 'knockout', name: 'Knockout hour', periodMin: 60, offsetMin: 30, seats: 9, levelHands: 5, bounty: true },
  { id: 'major', name: 'Daily major', periodMin: 1440, offsetMin: 18 * 60, seats: 9, levelHands: 5, bounty: false },
];

export function tournamentById(id) {
  return TOURNAMENTS.find((t) => t.id === id) ?? null;
}

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Where an event stands at `nowMs`: the slot to show (the running one while its registration is open,
 * else the next to start), whether the player can join, and the milliseconds to the start or the close.
 * @returns {{ number:number, startMs:number, seed:number, open:boolean, startsInMs:number, closesInMs:number }}
 */
export function eventState(ev, nowMs) {
  const period = ev.periodMin * 60000;
  const offset = ev.offsetMin * 60000;
  const current = Math.floor((nowMs - offset) / period);
  const start = current * period + offset;
  const open = nowMs - start <= LATE_REG_MS;
  const number = open ? current : current + 1;
  const startMs = number * period + offset;
  return {
    number, startMs, seed: hash(`${ev.id}:${startMs}`), open,
    startsInMs: Math.max(0, startMs - nowMs), closesInMs: open ? Math.max(0, start + LATE_REG_MS - nowMs) : 0,
  };
}

/** "m:ss", or "h:mm:ss" from an hour up. */
export function clockText(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
