// River Stakes — the starting-hand chart (a study tool): which two-card holdings to open from each seat.
// Hands are scored with the Chen formula; each seat opens at or above its own cut-off, so a later
// seat's range always contains an earlier seat's.

import { rankOf, suitOf } from './rules/cards.js';

export const CHART_RANKS = 'AKQJT98765432';
/** Seat groups, earliest first, with their opening cut-offs. */
export const CHART_SEATS = [
  { id: 'early', min: 9 },
  { id: 'middle', min: 8 },
  { id: 'late', min: 6 },
  { id: 'smallBlind', min: 7 },
];

const HIGH = { 14: 10, 13: 8, 12: 7, 11: 6 };

/** Chen score of a holding: ranks 2..14, suited or not. */
export function chenScore(r1, r2, suited) {
  const hi = Math.max(r1, r2);
  const lo = Math.min(r1, r2);
  const pts = (r) => HIGH[r] ?? r / 2;
  if (hi === lo) return Math.max(5, Math.ceil(pts(hi) * 2));
  let score = pts(hi);
  if (suited) score += 2;
  const gap = hi - lo - 1;
  score -= gap === 0 ? 0 : gap === 1 ? 1 : gap === 2 ? 2 : gap === 3 ? 4 : 5;
  if (gap <= 1 && hi < 12) score += 1;
  return Math.ceil(score);
}

/** "AKs", "QJo", "99" for two ranks (2..14) and suitedness; the higher rank first. */
export function handCode(r1, r2, suited) {
  const hi = Math.max(r1, r2);
  const lo = Math.min(r1, r2);
  const c = (r) => CHART_RANKS[14 - r];
  return hi === lo ? c(hi) + c(lo) : c(hi) + c(lo) + (suited ? 's' : 'o');
}

/** The code of two cards (ints 0..51). */
export function codeOfCards(a, b) {
  return handCode(rankOf(a), rankOf(b), suitOf(a) === suitOf(b));
}

/** Whether the chart opens a holding from a seat group (an id of CHART_SEATS). */
export function opens(code, seat) {
  const s = CHART_SEATS.find((x) => x.id === seat);
  if (!s) throw new Error('bad seat ' + seat);
  const r1 = 14 - CHART_RANKS.indexOf(code[0]);
  const r2 = 14 - CHART_RANKS.indexOf(code[1]);
  return chenScore(r1, r2, code[2] === 's') >= s.min;
}

/** The 13 × 13 grid: pairs on the diagonal, suited above it, offsuit below. */
export function chartGrid(seat) {
  return CHART_RANKS.split('').map((rowRank, i) => CHART_RANKS.split('').map((colRank, j) => {
    const code = i === j ? rowRank + colRank : i < j ? rowRank + colRank + 's' : colRank + rowRank + 'o';
    return { code, open: opens(code, seat) };
  }));
}

/** The opening holdings of a seat group as three lists, strongest first: pairs, suited, offsuit. */
export function chartLists(seat) {
  const out = { pairs: [], suited: [], offsuit: [] };
  for (const row of chartGrid(seat)) {
    for (const cell of row) {
      if (!cell.open) continue;
      (cell.code.length === 2 ? out.pairs : cell.code[2] === 's' ? out.suited : out.offsuit).push(cell.code);
    }
  }
  return out;
}
