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

// { count, text }: how many of the treat the money buys, as a sentence. Below
// the price the sentence becomes a goal.
export function treatMessage(money, treat) {
  if (!(money > 0)) return { count: 0, text: 'Your first ride buys a cupcake.' };
  const count = Math.floor(Math.round(money * 100) / Math.round(treat.price * 100));
  if (count === 0) {
    const short = Math.round((treat.price - money) * 100) / 100;
    return { count, text: `${formatEuros(short)} more and that's a ${treat.one}.` };
  }
  return { count, text: `That's ${count} ${count === 1 ? treat.one : treat.many}, pedalled for.` };
}
