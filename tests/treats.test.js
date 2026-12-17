import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TREATS, BOUGHT, GOAL, SECRETS, treatMessage } from '../src/treats.js';

const find = one => TREATS.find(t => t.one === one);

test('the VIVES price list', () => {
  assert.deepEqual(TREATS.map(t => [t.one, t.price]), [
    ['sandwich', 3.40], ['luxe sandwich', 4.90], ['cupcake', 1.60], ['meal at The Cube', 6.00],
    ['small pasta', 5.50], ['VIVES hoodie', 22.00], ['VIVES high-vis jacket', 4.80]]);
});

test('what the money buys', () => {
  assert.deepEqual(treatMessage(71.28, find('luxe sandwich')), { count: 14, text: "That's 14 luxe sandwiches, pedalled for.", highlight: '14 luxe sandwiches' });
  assert.deepEqual(treatMessage(6.00, find('meal at The Cube')), { count: 1, text: "That's 1 meal at The Cube, pedalled for.", highlight: '1 meal at The Cube' });
});

test('below the price it becomes a goal', () => {
  assert.deepEqual(treatMessage(15.28, find('VIVES hoodie')), { count: 0, text: "€6,72 more and that's a VIVES hoodie.", highlight: '€6,72 more' });
});

test('no money yet', () => {
  assert.deepEqual(treatMessage(0, find('sandwich')), { count: 0, text: 'Your first ride buys a cupcake.', highlight: 'a cupcake' });
});

test('floating point does not lose a sandwich', () => {
  assert.equal(treatMessage(6.80, find('sandwich')).count, 2);
});

test('other wordings say the same amount, and the highlight is in each', () => {
  const texts = BOUGHT.map((_, way) => treatMessage(71.28, find('luxe sandwich'), way));
  assert.equal(new Set(texts.map(t => t.text)).size, BOUGHT.length);
  for (const t of texts) {
    assert.equal(t.count, 14);
    assert.ok(t.text.includes('14 luxe sandwiches'), t.text);
  }
  assert.equal(treatMessage(71.28, find('luxe sandwich'), 7).text, '14 luxe sandwiches. The car is jealous.');
});

test('the goal has its own wordings', () => {
  const texts = GOAL.map((_, way) => treatMessage(15.28, find('VIVES hoodie'), way).text);
  assert.deepEqual(texts, [
    "€6,72 more and that's a VIVES hoodie.",
    '€6,72 more. A VIVES hoodie is just a few rides away.',
    'Keep pedalling: €6,72 more for a VIVES hoodie.']);
});

test('any whole number picks a wording', () => {
  assert.equal(treatMessage(71.28, find('luxe sandwich'), BOUGHT.length).text, treatMessage(71.28, find('luxe sandwich'), 0).text);
});

test('the rare hidden lines each highlight a part of themselves', () => {
  assert.ok(SECRETS.length >= 3);
  for (const s of SECRETS) {
    assert.ok(s.text.includes(s.highlight), s.text);
    assert.equal(s.text.split(s.highlight).length, 2, `highlight once: ${s.text}`);
  }
  assert.ok(SECRETS.some(s => /parking spot in Kortrijk/.test(s.text)));
});
