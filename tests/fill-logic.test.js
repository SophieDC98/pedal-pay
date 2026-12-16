import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultMonth, monthChoices, planMonth, rateFromLines, travelPurpose } from '../src/fill-logic.js';

test('defaultMonth: previous month before the 15th, current month from the 15th', () => {
  assert.deepEqual(defaultMonth('2026-11-14'), { year: 2026, month0: 9 });
  assert.deepEqual(defaultMonth('2026-11-15'), { year: 2026, month0: 10 });
  assert.deepEqual(defaultMonth('2027-01-03'), { year: 2026, month0: 11 });
});

test('planMonth adds the month\'s rides that ERPx lacks and removes bike lines that are not rides', () => {
  const rides = ['2026-10-30', '2026-11-02', '2026-11-03', '2026-11-16'];
  const bikeDays = new Set(['2026-11-03', '2026-11-05', '2026-12-01']);
  assert.deepEqual(planMonth(rides, bikeDays, 2026, 10), {
    add: ['2026-11-02', '2026-11-16'],
    remove: ['2026-11-05'],
  });
});

test('planMonth with everything in place has nothing to do', () => {
  assert.deepEqual(planMonth(['2026-11-02'], new Set(['2026-11-02']), 2026, 10), { add: [], remove: [] });
});

test('travelPurpose uses the Dutch month name', () => {
  assert.equal(travelPurpose(2026, 10), 'Fietsvergoeding november 2026');
  assert.equal(travelPurpose(2027, 0), 'Fietsvergoeding januari 2027');
});

test('rateFromLines works out the rate per km from bike lines, ignoring odd ones', () => {
  assert.equal(rateFromLines([{ quantity: 18, amount: 6.84 }, { quantity: 6, amount: 2.28 }]), 0.38);
  assert.equal(rateFromLines([{ quantity: 0, amount: 0 }, { quantity: 10, amount: 55 }, { quantity: 12, amount: 4.32 }]), 0.36);
  assert.equal(rateFromLines([]), null);
  assert.equal(rateFromLines([{ quantity: 18, amount: undefined }]), null);
});

test('monthChoices: up to three months with rides, newest first', () => {
  const rides = ['2026-08-03', '2026-09-01', '2026-10-05', '2026-10-06', '2026-11-02', '2026-12-01'];
  assert.deepEqual(monthChoices(rides, '2026-12-16'), [
    { year: 2026, month0: 11, rides: 1, picked: true },
    { year: 2026, month0: 10, rides: 1, picked: false },
    { year: 2026, month0: 9, rides: 2, picked: false },
  ]);
});

test('monthChoices picks the month the 15th rule suggests when it has rides', () => {
  const rides = ['2026-11-02', '2026-11-03', '2026-12-01'];
  assert.deepEqual(monthChoices(rides, '2026-12-03').map(c => c.picked), [false, true]);
});

test('monthChoices picks the newest month when the suggested one has no rides', () => {
  assert.deepEqual(monthChoices(['2026-09-01', '2026-08-01'], '2026-12-03').map(c => c.picked), [true, false]);
});

test('monthChoices without rides is empty, and never offers future months', () => {
  assert.deepEqual(monthChoices([], '2026-12-03'), []);
  assert.deepEqual(monthChoices(['2027-01-04', '2026-12-01'], '2026-12-03').map(c => c.month0), [11]);
});
