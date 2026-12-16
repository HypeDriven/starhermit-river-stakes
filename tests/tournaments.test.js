import test from 'node:test';
import assert from 'node:assert/strict';
import { TOURNAMENTS, LATE_REG_MS, eventState, clockText, tournamentById } from '../js/tournaments.js';

const T0 = Date.UTC(2026, 11, 6, 12, 0, 0); // 12:00 UTC

test('events start on the UTC clock and registration stays open for five minutes', () => {
  const turbo = tournamentById('turbo');
  const at = eventState(turbo, T0 + 2 * 60000);
  assert.equal(at.open, true);
  assert.equal(at.startMs, T0);
  assert.equal(at.closesInMs, LATE_REG_MS - 2 * 60000);
  const after = eventState(turbo, T0 + 6 * 60000);
  assert.equal(after.open, false);
  assert.equal(after.startMs, T0 + 15 * 60000);
  assert.equal(after.startsInMs, 9 * 60000);
  const major = eventState(tournamentById('major'), T0);
  assert.equal(major.startMs, Date.UTC(2026, 11, 6, 18, 0, 0));
  assert.equal(eventState(tournamentById('knockout'), T0).startMs, T0 + 30 * 60000);
});

test('everyone who joins an event gets the same seed; other events and slots differ', () => {
  const turbo = tournamentById('turbo');
  assert.equal(eventState(turbo, T0 + 1000).seed, eventState(turbo, T0 + 200000).seed);
  assert.notEqual(eventState(turbo, T0 + 1000).seed, eventState(turbo, T0 + 15 * 60000 + 1000).seed);
  assert.notEqual(eventState(turbo, T0).seed, eventState(tournamentById('knockout'), T0).seed);
});

test('clock text', () => {
  assert.equal(clockText(0), '0:00');
  assert.equal(clockText(65000), '1:05');
  assert.equal(clockText(3600000 + 61000), '1:01:01');
  assert.ok(TOURNAMENTS.every((t) => t.seats >= 2 && t.seats <= 9));
});
