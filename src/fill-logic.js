// Pure helpers for the fill bookmark. Bundled into the bookmark together with
// dates.js, so this file imports nothing.

const MONTHS_NL = ['januari', 'februari', 'maart', 'april', 'mei', 'juni',
  'juli', 'augustus', 'september', 'oktober', 'november', 'december'];

// Before the 15th people claim last month; from the 15th, this month.
export function defaultMonth(todayKey) {
  const [y, m, d] = todayKey.split('-').map(Number);
  const back = d < 15 ? 1 : 0;
  const date = new Date(y, m - 1 - back, 1);
  return { year: date.getFullYear(), month0: date.getMonth() };
}

// The months the fill bookmark offers: up to three months with rides, newest
// first, none after today's month. The month the 15th rule suggests is picked
// when it has rides, otherwise the newest.
export function monthChoices(rides, todayKey) {
  const thisMonth = todayKey.slice(0, 7);
  const counts = new Map();
  for (const key of rides) {
    const month = key.slice(0, 7);
    if (month <= thisMonth) counts.set(month, (counts.get(month) || 0) + 1);
  }
  const months = [...counts.keys()].sort().reverse().slice(0, 3);
  const suggested = defaultMonth(todayKey);
  const suggestedKey = `${suggested.year}-${String(suggested.month0 + 1).padStart(2, '0')}`;
  const pick = months.includes(suggestedKey) ? suggestedKey : months[0];
  return months.map(month => ({
    year: Number(month.slice(0, 4)),
    month0: Number(month.slice(5, 7)) - 1,
    rides: counts.get(month),
    picked: month === pick,
  }));
}

// What the fill bookmark does to one month so ERPx matches the app: add the
// rides ERPx lacks, remove the bike lines that are not rides.
export function planMonth(rides, bikeDays, year, month0) {
  const prefix = `${year}-${String(month0 + 1).padStart(2, '0')}-`;
  const rideSet = new Set(rides.filter(k => k.startsWith(prefix)));
  const add = [...rideSet].filter(k => !bikeDays.has(k)).sort();
  const remove = [...bikeDays].filter(k => k.startsWith(prefix) && !rideSet.has(k)).sort();
  return { add, remove };
}

// The rate per km ERPx pays, worked out from bike lines' km and amount: the
// middle one of the plausible rates (5 cents to 2 euros), or null.
export function rateFromLines(lines) {
  const rates = lines
    .map(l => Number(l.amount) / Number(l.quantity))
    .filter(r => Number.isFinite(r) && r >= 0.05 && r <= 2)
    .sort((a, b) => a - b);
  if (!rates.length) return null;
  return Math.round(rates[Math.floor((rates.length - 1) / 2)] * 10000) / 10000;
}

export function travelPurpose(year, month0) {
  return `Fietsvergoeding ${MONTHS_NL[month0]} ${year}`;
}
