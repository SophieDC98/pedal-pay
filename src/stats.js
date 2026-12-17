// The numbers on the main screen, the streak, and when to show the morning prompt.

import { fromKey, toKey, isWorkday } from './dates.js';

export function totals(state, { year, month0 }) {
  const prefix = month0 === undefined
    ? `${year}-`
    : `${year}-${String(month0 + 1).padStart(2, '0')}-`;
  const rides = Object.entries(state.answers)
    .filter(([key, ride]) => ride === true && key.startsWith(prefix)).length;
  const km = Math.round(rides * (state.kmPerRide || 0) * 100) / 100;
  const euros = Math.round(km * (state.ratePerKm || 0) * 100) / 100;
  return { rides, km, euros };
}

// Rides, km and euros for each month of a year, January first.
export function monthlyTotals(state, year) {
  return Array.from({ length: 12 }, (_, month0) => totals(state, { year, month0 }));
}

// The year's km shown as a forest: the CO2 kept out of the air versus driving,
// and the trees that stands for. One tree takes in about 22 kg a year, so the
// tree count matches the drawing on the year overview (see docs/adr/look.md).
export const CO2_PER_KM = 0.15; // kg of CO2 an average car makes per km
export const KG_PER_TREE = 22;  // kg of CO2 a young tree takes in over a year

export function co2SavedKg(km) {
  return Math.round((km > 0 ? km : 0) * CO2_PER_KM);
}

export function forestTrees(kg) {
  return kg > 0 ? Math.max(1, Math.round(kg / KG_PER_TREE)) : 0;
}

// The headline above the forest, growing with it.
export function forestPraise(n) {
  if (n <= 0) return '';
  if (n <= 2) return 'Your forest is starting.';
  if (n <= 5) return 'Your grove is filling in.';
  if (n <= 9) return "You've grown a small forest.";
  if (n <= 15) return "You've raised a proper forest.";
  return "You've grown a whole woodland.";
}

// Days in a row with a ride, counting back from today. A marked weekend or
// holiday counts; an unmarked one is skipped. The first workday without a ride
// ends the streak, except today while it has no answer yet.
export function streak(state, todayKey) {
  const day = fromKey(todayKey);
  if (!(todayKey in state.answers)) day.setDate(day.getDate() - 1);
  let count = 0;
  for (let i = 0; i < 1000; i++) {
    const key = toKey(day);
    if (state.answers[key] === true) count++;
    else if (isWorkday(key)) break;
    day.setDate(day.getDate() - 1);
  }
  return count;
}

export function needsPrompt(state, todayKey) {
  return isWorkday(todayKey) && !(todayKey in state.answers);
}

// Minutes after midnight for an 'HH:MM' time; 09:00 when it cannot be read.
export function minutesOf(time) {
  const m = /^(\d{2}):(\d{2})$/.exec(time ?? '');
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return 9 * 60;
  return Number(m[1]) * 60 + Number(m[2]);
}

// The morning prompt shows once the reminder time has passed on a day that needs it.
export function promptDue(state, todayKey, minutesNow) {
  return needsPrompt(state, todayKey) && minutesNow >= minutesOf(state.reminderTime);
}

// Euros the Belgian way: €1.234,50.
const euroFormat = new Intl.NumberFormat('nl-BE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatEuros(n) {
  return `€${euroFormat.format(n)}`;
}
