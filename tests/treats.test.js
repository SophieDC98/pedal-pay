import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TREATS, treatMessage } from '../src/treats.js';

const find = one => TREATS.find(t => t.one === one);

test('the VIVES price list', () => {
  assert.deepEqual(TREATS.map(t => [t.one, t.price]), [
    ['sandwich', 3.40], ['luxe sandwich', 4.90], ['cupcake', 1.60], ['meal at The Cube', 6.00],
    ['small pasta', 5.50], ['VIVES hoodie', 22.00], ['VIVES high-vis jacket', 4.80]]);
});

test('what the money buys', () => {
  assert.deepEqual(treatMessage(71.28, find('luxe sandwich')), { count: 14, text: "That's 14 luxe sandwiches, pedalled for." });
  assert.deepEqual(treatMessage(6.00, find('meal at The Cube')), { count: 1, text: "That's 1 meal at The Cube, pedalled for." });
});

test('below the price it becomes a goal', () => {
  assert.deepEqual(treatMessage(15.28, find('VIVES hoodie')), { count: 0, text: "€6,72 more and that's a VIVES hoodie." });
});

test('no money yet', () => {
  assert.deepEqual(treatMessage(0, find('sandwich')), { count: 0, text: 'Your first ride buys a cupcake.' });
});

test('floating point does not lose a sandwich', () => {
  assert.equal(treatMessage(6.80, find('sandwich')).count, 2);
});
