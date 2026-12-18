import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TREATS, BOUGHT_WAYS, GOAL_WAYS, SECRET_COUNT, treatName, secretLine, treatMessage } from '../src/treats.js';

const find = id => TREATS.find(t => t.id === id);

test('the VIVES price list', () => {
  assert.deepEqual(TREATS.map(t => [treatName(t)[0], t.price]), [
    ['sandwich', 3.40], ['luxe sandwich', 4.90], ['cupcake', 1.60], ['meal at The Cube', 6.00],
    ['small pasta', 5.50], ['VIVES hoodie', 22.00], ['VIVES high-vis jacket', 4.80]]);
});

test('what the money buys', () => {
  assert.deepEqual(treatMessage(71.28, find('luxe')), { count: 14, text: "That's 14 luxe sandwiches, pedalled for.", highlight: '14 luxe sandwiches' });
  assert.deepEqual(treatMessage(6.00, find('cube')), { count: 1, text: "That's 1 meal at The Cube, pedalled for.", highlight: '1 meal at The Cube' });
});

test('below the price it becomes a goal', () => {
  assert.deepEqual(treatMessage(15.28, find('hoodie')), { count: 0, text: "€6,72 more and that's a VIVES hoodie.", highlight: '€6,72 more' });
});

test('no money yet', () => {
  assert.deepEqual(treatMessage(0, find('sandwich')), { count: 0, text: 'Your first ride buys a cupcake.', highlight: 'a cupcake' });
});

test('floating point does not lose a sandwich', () => {
  assert.equal(treatMessage(6.80, find('sandwich')).count, 2);
});

test('other wordings say the same amount, and the highlight is in each', () => {
  const texts = Array.from({ length: BOUGHT_WAYS }, (_, way) => treatMessage(71.28, find('luxe'), way));
  assert.equal(new Set(texts.map(t => t.text)).size, BOUGHT_WAYS);
  for (const t of texts) {
    assert.equal(t.count, 14);
    assert.ok(t.text.includes('14 luxe sandwiches'), t.text);
  }
  assert.equal(treatMessage(71.28, find('luxe'), 7).text, '14 luxe sandwiches. The car is jealous.');
});

test('the goal has its own wordings', () => {
  const texts = Array.from({ length: GOAL_WAYS }, (_, way) => treatMessage(15.28, find('hoodie'), way).text);
  assert.deepEqual(texts, [
    "€6,72 more and that's a VIVES hoodie.",
    '€6,72 more. A VIVES hoodie is just a few rides away.',
    'Keep pedalling: €6,72 more for a VIVES hoodie.']);
});

test('any whole number picks a wording', () => {
  assert.equal(treatMessage(71.28, find('luxe'), BOUGHT_WAYS).text, treatMessage(71.28, find('luxe'), 0).text);
});

test('the rare hidden lines each highlight a part of themselves, in every language', () => {
  assert.ok(SECRET_COUNT >= 3);
  for (const lang of ['en', 'nl', 'fr', 'de']) {
    for (let i = 0; i < SECRET_COUNT; i++) {
      const s = secretLine(i, lang);
      assert.ok(s.text.includes(s.highlight), s.text);
      assert.equal(s.text.split(s.highlight).length, 2, `highlight once: ${s.text}`);
    }
  }
  assert.match(secretLine(0).text, /parking spot in Kortrijk/);
});

test('the treats speak every language, and the highlight is always in the sentence', () => {
  assert.equal(treatMessage(71.28, find('luxe'), 0, 'nl').text, 'Dat is 14 luxe broodjes, bij elkaar gefietst.');
  assert.equal(treatMessage(15.28, find('hoodie'), 0, 'nl').text, 'Nog €6,72 en je hebt een VIVES-hoodie.');
  assert.equal(treatMessage(0, find('sandwich'), 0, 'fr').text, 'Votre premier trajet vous offre un cupcake.');
  assert.equal(treatMessage(15.28, find('hoodie'), 1, 'de').text, 'Noch €6,72. Ein VIVES-Hoodie ist nur ein paar Fahrten entfernt.');
  for (const lang of ['en', 'nl', 'fr', 'de']) {
    for (const t of TREATS) {
      for (const money of [0, 1, 30, 71.28]) {
        for (let way = 0; way < BOUGHT_WAYS; way++) {
          const m = treatMessage(money, t, way, lang);
          assert.ok(m.text.includes(m.highlight), `${lang}: ${m.text}`);
          assert.doesNotMatch(m.text, /\{/, `${lang}: ${m.text}`);
        }
      }
    }
  }
});
