// What the month's money buys at VIVES. One line per item; a new price is a
// one-line change. The names and the ways of saying it are in src/i18n.js
// (treat_names, bought, goal, secrets), in every language.

import { formatEuros } from './stats.js';
import { TEXT, tr } from './i18n.js';

export const TREATS = [
  { id: 'sandwich', price: 3.40 },
  { id: 'luxe', price: 4.90 },
  { id: 'cupcake', price: 1.60 },
  { id: 'cube', price: 6.00 },
  { id: 'pasta', price: 5.50 },
  { id: 'hoodie', price: 22.00 },
  { id: 'jacket', price: 4.80 },
];

const words = lang => TEXT[lang] || TEXT.en;

// The treat's name in a language: [one, many, with article].
export function treatName(treat, lang = 'en') {
  return words(lang).treat_names[treat.id];
}

// How many ways each kind of sentence has; the same in every language.
export const BOUGHT_WAYS = TEXT.en.bought.length;
export const GOAL_WAYS = TEXT.en.goal.length;
export const SECRET_COUNT = TEXT.en.secrets.length;

// A rare hidden line: a joke instead of a real price, for a sharp-eyed
// colleague. It ignores the amount, so it carries its own highlight.
export function secretLine(i, lang = 'en') {
  const [text, highlight] = words(lang).secrets[i % SECRET_COUNT];
  return { text, highlight };
}

const fill = (template, h, a) => template
  .replace('{h}', h)
  .replace('{a}', a)
  .replace('{A}', a.charAt(0).toUpperCase() + a.slice(1))
  .replace(/^./, c => c.toUpperCase());

// { count, text, highlight }: how many of the treat the money buys, as a
// sentence, and the part of it to stand out. Below the price the sentence
// becomes a goal. `way` picks the wording; any whole number works.
export function treatMessage(money, treat, way = 0, lang = 'en') {
  const w = words(lang);
  if (!(money > 0)) {
    const highlight = w.first_ride_h;
    return { count: 0, text: tr(lang, 'first_ride', { h: highlight }), highlight };
  }
  const [one, many, withArticle] = treatName(treat, lang);
  const count = Math.floor(Math.round(money * 100) / Math.round(treat.price * 100));
  if (count === 0) {
    const short = tr(lang, 'more', { amount: formatEuros(Math.round((treat.price - money) * 100) / 100) });
    return { count, text: fill(w.goal[way % GOAL_WAYS], short, withArticle), highlight: short };
  }
  const highlight = `${count} ${count === 1 ? one : many}`;
  return { count, text: fill(w.bought[way % BOUGHT_WAYS], highlight, withArticle), highlight };
}
