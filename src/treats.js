// What the month's money buys at VIVES. One line per item; a new price is a
// one-line change.

import { formatEuros } from './stats.js';

export const TREATS = [
  { one: 'sandwich', many: 'sandwiches', price: 3.40 },
  { one: 'luxe sandwich', many: 'luxe sandwiches', price: 4.90 },
  { one: 'cupcake', many: 'cupcakes', price: 1.60 },
  { one: 'meal at The Cube', many: 'meals at The Cube', price: 6.00 },
  { one: 'small pasta', many: 'small pastas', price: 5.50 },
  { one: 'VIVES hoodie', many: 'VIVES hoodies', price: 22.00 },
  { one: 'VIVES high-vis jacket', many: 'VIVES high-vis jackets', price: 4.80 },
];

// Ways of saying it. Each gets the part that stands out, such as
// "14 sandwiches", and puts it in a sentence.
export const BOUGHT = [
  h => `That's ${h}, pedalled for.`,
  h => `${h}. Your legs paid, ERPx reimburses.`,
  h => `You cycled your way to ${h}.`,
  h => `${h}, and not a single parking ticket.`,
  h => `Your calves have earned ${h}.`,
  h => `${h}, powered by pure leg day.`,
  h => `Every pedal stroke counted: ${h}.`,
  h => `${h}. The car is jealous.`,
  h => `That's ${h} you biked into existence.`,
];

// Below the price: the money still to go, such as "€6,72 more", and the treat.
export const GOAL = [
  (h, one) => `${h} and that's a ${one}.`,
  (h, one) => `${h}. A ${one} is just a few rides away.`,
  (h, one) => `Keep pedalling: ${h} for a ${one}.`,
];

// Rare hidden lines. Once in a while the treat is one of these jokes instead
// of a real price, so there is a small surprise for a sharp-eyed colleague.
// They ignore the amount, so each carries its own highlight.
export const SECRETS = [
  { text: "That's half a parking spot in Kortrijk.", highlight: 'half a parking spot' },
  { text: "That's 0,0001 Teslas.", highlight: '0,0001 Teslas' },
  { text: 'That buys 3 secret biscuits in the staff room.', highlight: '3 secret biscuits' },
];

// { count, text, highlight }: how many of the treat the money buys, as a
// sentence, and the part of it to stand out. Below the price the sentence
// becomes a goal. `way` picks the wording; any whole number works.
export function treatMessage(money, treat, way = 0) {
  if (!(money > 0)) return { count: 0, text: 'Your first ride buys a cupcake.', highlight: 'a cupcake' };
  const count = Math.floor(Math.round(money * 100) / Math.round(treat.price * 100));
  if (count === 0) {
    const short = `${formatEuros(Math.round((treat.price - money) * 100) / 100)} more`;
    return { count, text: GOAL[way % GOAL.length](short, treat.one), highlight: short };
  }
  const highlight = `${count} ${count === 1 ? treat.one : treat.many}`;
  return { count, text: BOUGHT[way % BOUGHT.length](highlight), highlight };
}
