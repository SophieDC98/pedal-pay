import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LANGUAGES, LOCALES, TEXT, pickLanguage, tr } from '../src/i18n.js';

test('four languages, each with its own locale', () => {
  assert.deepEqual(Object.keys(LANGUAGES), ['nl', 'en', 'fr', 'de']);
  assert.deepEqual(LANGUAGES, { nl: 'Nederlands', en: 'English', fr: 'Français', de: 'Deutsch' });
  assert.deepEqual(LOCALES, { nl: 'nl-BE', en: 'en-GB', fr: 'fr-BE', de: 'de-BE' });
});

test('every language has exactly the same texts as English', () => {
  const keys = Object.keys(TEXT.en).sort();
  for (const lang of ['nl', 'fr', 'de']) assert.deepEqual(Object.keys(TEXT[lang]).sort(), keys, lang);
});

test('lists keep the same length in every language', () => {
  for (const [key, value] of Object.entries(TEXT.en)) {
    if (!Array.isArray(value)) continue;
    for (const lang of ['nl', 'fr', 'de']) assert.equal(TEXT[lang][key].length, value.length, `${lang}.${key}`);
  }
});

test('the saved choice wins, then the browser language, then English', () => {
  assert.equal(pickLanguage('de', ['nl-BE']), 'de');
  assert.equal(pickLanguage(null, ['fr-BE', 'nl']), 'fr');
  assert.equal(pickLanguage(null, ['es-ES', 'nl-NL']), 'nl');
  assert.equal(pickLanguage(null, ['es-ES', 'it']), 'en');
  assert.equal(pickLanguage('xx', []), 'en');
  assert.equal(pickLanguage(undefined, undefined), 'en');
});

test('tr fills in values and counts', () => {
  assert.equal(tr('en', 'rides', { n: 1 }), '1 ride');
  assert.equal(tr('en', 'rides', { n: 11 }), '11 rides');
  assert.equal(tr('nl', 'rides', { n: 11 }), '11 ritten');
  assert.equal(tr('fr', 'rides', { n: 1 }), '1 trajet');
  assert.equal(tr('de', 'rides', { n: 2 }), '2 Fahrten');
  assert.equal(tr('en', 'earned_in', { period: 'November' }), 'earned in November');
  assert.equal(tr('nl', 'earned_in', { period: 'november' }), 'verdiend in november');
});

test('an unknown language falls back to English', () => {
  assert.equal(tr('xx', 'this_month'), 'This month');
});

test('the forest caption agrees with the number of trees', () => {
  assert.equal(tr('de', 'forest_caption', { kg: 24, n: 1 }), '24 kg CO₂ eingespart, so viel wie 1 Baum aufnimmt.');
  assert.equal(tr('de', 'forest_caption', { kg: 66, n: 3 }), '66 kg CO₂ eingespart, so viel wie 3 Bäume aufnehmen.');
  assert.equal(tr('nl', 'forest_caption', { kg: 24, n: 1 }), '24 kg CO₂ bespaard, zoveel als 1 boom opneemt.');
  assert.equal(tr('en', 'forest_caption', { kg: 66, n: 3 }), '66 kg of CO₂ saved, taking the role of 3 trees.');
});
