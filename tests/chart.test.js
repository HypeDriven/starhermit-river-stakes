import test from 'node:test';
import assert from 'node:assert/strict';
import { CHART_SEATS, chenScore, handCode, codeOfCards, opens, chartGrid, chartLists } from '../js/chart.js';

test('Chen scores of known holdings', () => {
  assert.equal(chenScore(14, 14, false), 20);
  assert.equal(chenScore(13, 13, false), 16);
  assert.equal(chenScore(14, 13, true), 12);
  assert.equal(chenScore(14, 13, false), 10);
  assert.equal(chenScore(2, 2, false), 5);
  assert.equal(chenScore(7, 2, false) < 0, true);
});

test('codes: cards to holdings', () => {
  assert.equal(handCode(13, 14, true), 'AKs');
  assert.equal(codeOfCards(12 + 0, 11 + 13), 'AKo'); // As, Kh
  assert.equal(codeOfCards(12, 11), 'AKs'); // As, Ks
  assert.equal(codeOfCards(7, 7 + 13), '99');
});

test('ranges grow from early to late and the grid agrees with the lists', () => {
  for (const row of chartGrid('early')) for (const c of row) if (c.open) assert.ok(opens(c.code, 'middle') && opens(c.code, 'late'), c.code);
  for (const s of CHART_SEATS) {
    assert.ok(opens('AA', s.id));
    assert.ok(!opens('72o', s.id));
    const l = chartLists(s.id);
    assert.equal(l.pairs.length + l.suited.length + l.offsuit.length, chartGrid(s.id).flat().filter((c) => c.open).length);
  }
  assert.ok(opens('AKs', 'early'));
  assert.ok(!opens('T9o', 'early'));
  assert.ok(opens('T9s', 'late'));
  assert.equal(chartGrid('late').length, 13);
});
