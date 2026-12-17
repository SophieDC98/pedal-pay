// Pedal Pay's screens. The only module that touches the page, storage and notifications.

import { toKey, fromKey, monthDays } from './dates.js';
import { STORAGE_KEY, loadState, saveState, setAnswer, clearAnswer, isSetUp, parseDecimal } from './store.js';
import { totals, monthlyTotals, streak, promptDue, needsPrompt, formatEuros } from './stats.js';
import { TREATS, SECRETS, treatMessage } from './treats.js';
import { bookmarkUrl, sourceHash, fetchBookmarkSources } from './bookmark.js';
import { VERSION } from './version.js';

const $ = id => document.getElementById(id);
// Binds a handler, skipping an element that an older cached page lacks, so a
// half-updated app still starts instead of showing nothing.
function on(id, type, fn) {
  const el = $(id);
  if (el) el.addEventListener(type, fn);
}
const storage = (() => { try { return window.localStorage; } catch { return null; } })();
const views = ['setup', 'main', 'settings'];
const monthName = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' });
const monthOnly = new Intl.DateTimeFormat('en-GB', { month: 'long' });
const MONTH_LETTERS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const SMILE = '<svg width="22" height="11" viewBox="0 0 22 11" aria-hidden="true"><path d="M2 0a9 9 0 0 0 18 0" fill="none" stroke="#E00020" stroke-width="4"/></svg>';
const dayName = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const SAVED_MS = 900;

let state = loadState(storage);
let scope = 'month';
let shown = null; // { year, month0 } of the calendar
let lastDay = null; // the day the screens were last set up for
let savedTimer = null;
// Which VIVES treat the month's money is shown in; a new one on opening, on
// switching to this month and on a click, never by itself.
let treatIndex = Math.floor(Math.random() * TREATS.length);
let treatWay = Math.floor(Math.random() * 1000);
// About one treat in fourteen is a rare hidden line instead of a real price.
const rollSecret = () => (Math.random() < 1 / 14 ? Math.floor(Math.random() * SECRETS.length) : null);
let treatSecret = rollSecret();

// The browser tests pin the date and time with 'pedal-pay-today' and 'pedal-pay-now'.
function pinned(key) {
  try { return storage?.getItem(key) || null; } catch { return null; }
}

function today() {
  return pinned('pedal-pay-today') || toKey(new Date());
}

function minutesNow() {
  const p = pinned('pedal-pay-now');
  if (p) return Number(p.slice(0, 2)) * 60 + Number(p.slice(3, 5));
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

function show(view) {
  for (const v of views) $(v).hidden = v !== view;
  $('open-settings').hidden = view !== 'main';
}

// Keeps the state in the window even when the browser refuses to store it,
// and tells the user that it will not be kept.
function save(next) {
  // The fill bookmark's small window saves the allowed sites; never overwrite
  // them with this window's older copy.
  state = { ...next, allowedSites: loadState(storage).allowedSites };
  $('storage-warning').hidden = saveState(storage, state);
}

function resetToToday() {
  const t = today();
  const d = fromKey(t);
  lastDay = t;
  shown = { year: d.getFullYear(), month0: d.getMonth() };
  scope = 'month';
}

function showMain() {
  if (!shown) resetToToday();
  renderMain();
  show('main');
}

// Runs at start, on focus, when the window comes back and every minute:
// moves to a new day and shows the morning prompt once it is due.
// On the same day it leaves the user where they are.
function refresh() {
  if (!isSetUp(state)) return;
  const t = today();
  const newDay = t !== lastDay;
  if (newDay) resetToToday();
  const inSettings = !$('settings').hidden;
  if (!inSettings && (newDay || !$('main').hidden)) showMain();
  if (!inSettings && $('prompt').hidden && promptDue(state, t, minutesNow())) showPrompt();
}

function showPrompt() {
  clearTimeout(savedTimer);
  $('prompt-date').textContent = dayName.format(fromKey(today()));
  $('prompt-ask').hidden = false;
  $('prompt-saved').hidden = true;
  $('prompt').classList.remove('leaving');
  $('prompt').hidden = false;
  notify();
}

function answer(ride) {
  save(setAnswer(state, today(), ride));
  renderMain();
  closeNotification();
  $('prompt-ask').hidden = true;
  $('prompt-saved').hidden = false;
  clearTimeout(savedTimer);
  savedTimer = setTimeout(() => {
    $('prompt').classList.add('leaving');
    savedTimer = setTimeout(() => { $('prompt').hidden = true; }, 350);
  }, SAVED_MS);
}

const kmText = n => n.toLocaleString('nl-BE');
const ridesText = n => `${n} ${n === 1 ? 'ride' : 'rides'}`;
const escapeHtml = text => text.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// The money in big type: a small euro sign, then the amount the Belgian way.
function showMoney(euros) {
  const text = formatEuros(euros);
  $('stat-euros').innerHTML = `<small>€</small>${escapeHtml(text.slice(1))}`;
  $('stat-euros').setAttribute('aria-label', text);
}

function renderMain() {
  const todayKey = today();
  const year = scope === 'year' ? fromKey(todayKey).getFullYear() : shown.year;
  const sum = totals(state, scope === 'year' ? { year } : { year: shown.year, month0: shown.month0 });

  $('scope-month').setAttribute('aria-pressed', String(scope === 'month'));
  $('scope-year').setAttribute('aria-pressed', String(scope === 'year'));
  showMoney(sum.euros);
  $('stat-period').textContent = scope === 'year'
    ? `earned in ${year}`
    : `earned in ${monthOnly.format(new Date(shown.year, shown.month0, 1))}`;
  $('stat-km').textContent = kmText(sum.km);
  $('stat-rides').textContent = ridesText(sum.rides);

  $('treat').hidden = scope !== 'month';
  if (scope === 'month') renderTreat(sum.euros);
  $('year-chart').hidden = scope !== 'year';
  $('month-view').hidden = scope === 'year';
  if (scope === 'year') renderYear(year, todayKey);

  const n = streak(state, todayKey);
  $('stat-streak').innerHTML = `${SMILE}${n} ${n === 1 ? 'day' : 'days'} in a row`;
  $('stat-streak').hidden = n === 0 || scope !== 'month';

  $('month-label').textContent = monthName.format(new Date(shown.year, shown.month0, 1));
  renderCalendar(todayKey);
}

function renderTreat(euros) {
  const { text, highlight } = (treatSecret !== null && euros > 0)
    ? SECRETS[treatSecret]
    : treatMessage(euros, TREATS[treatIndex], treatWay);
  const at = text.indexOf(highlight);
  $('treat').innerHTML = `${escapeHtml(text.slice(0, at))}<b>${escapeHtml(highlight)}</b>${escapeHtml(text.slice(at + highlight.length))}`
    + '<span class="next">Click for another</span>';
}

function nextTreat() {
  treatIndex = (treatIndex + 1) % TREATS.length;
  treatWay = Math.floor(Math.random() * 1000);
  treatSecret = rollSecret();
}

// Twelve columns: this month red, the others grey as context, future months
// dashed. Each column says its amount when hovered or focused, and a hidden
// table gives screen readers the same numbers.
function renderYear(year, todayKey) {
  const months = monthlyTotals(state, year);
  const now = fromKey(todayKey);
  const nowMonth = now.getFullYear() === year ? now.getMonth() : 11;
  const future = i => now.getFullYear() === year && i > now.getMonth();
  const max = Math.max(1, ...months.map(m => m.euros));
  const names = months.map((_, i) => monthOnly.format(new Date(year, i, 1)));
  const cols = months.map((m, i) => {
    const label = future(i) ? `${names[i]}: still to come` : `${names[i]}: ${formatEuros(m.euros)}, ${kmText(m.km)} km`;
    const height = future(i) ? 6 : Math.max(m.euros > 0 ? 4 : 1, Math.round(m.euros / max * 90));
    const value = i === nowMonth ? `<span class="val" style="bottom:${height + 4}px">${formatEuros(m.euros)}</span>` : '';
    const cls = `col${i === nowMonth ? ' now' : ''}${future(i) ? ' fut' : ''}`;
    return `<div class="${cls}" tabindex="0" aria-label="${escapeHtml(label)}">${value}`
      + `<div class="barcol" style="height:${height}px"></div><div class="tip" aria-hidden="true">${escapeHtml(label).replace(': ', ':<br>')}</div></div>`;
  }).join('');
  const letters = MONTH_LETTERS.map((l, i) => `<span${i === nowMonth ? ' class="now"' : ''}>${l}</span>`).join('');
  const rows = months.map((m, i) => `<tr><th>${names[i]}</th><td>${future(i) ? 'still to come' : formatEuros(m.euros)}</td></tr>`).join('');
  $('year-chart').innerHTML = `<h2>Your bike year</h2><div class="cols">${cols}</div>`
    + `<div class="months" aria-hidden="true">${letters}</div>`
    + `<table class="sr"><caption>Money earned per month in ${year}</caption>${rows}</table>`;
}

function renderCalendar(todayKey) {
  const cal = $('calendar');
  cal.replaceChildren();
  for (const w of WEEKDAYS) {
    const el = document.createElement('div');
    el.className = 'weekday';
    el.textContent = w;
    cal.append(el);
  }
  const days = monthDays(shown.year, shown.month0);
  for (let i = 0; i < days[0].weekday0Mon; i++) cal.append(document.createElement('div'));
  for (const d of days) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'day';
    b.dataset.key = d.key;
    b.textContent = String(d.day);
    const ride = state.answers[d.key] === true;
    if (d.holiday) b.classList.add('holiday');
    else if (!d.workday) b.classList.add('weekend');
    if (ride) b.classList.add('ride');
    if (d.key === todayKey) { b.classList.add('today'); b.setAttribute('aria-current', 'date'); }
    b.disabled = d.key > todayKey;
    b.setAttribute('aria-pressed', String(ride));
    b.setAttribute('aria-label', `${d.day} ${monthName.format(fromKey(d.key))}${ride ? ', ride' : ''}`);
    cal.append(b);
  }
}

function moveMonth(delta) {
  const d = new Date(shown.year, shown.month0 + delta, 1);
  shown = { year: d.getFullYear(), month0: d.getMonth() };
  scope = 'month';
  renderMain();
}

// Reads the km per ride from first-run setup; marks it when it is wrong.
function readSetupKm() {
  const input = $('setup-km');
  const error = $('setup-km-error');
  const value = parseDecimal(input.value);
  input.setAttribute('aria-invalid', String(value === null));
  error.hidden = value !== null;
  error.textContent = value === null ? 'Enter a number above 0, like 18 or 12,5' : '';
  return value;
}

function readReminder() {
  const input = $('settings-reminder');
  const ok = /^\d{2}:\d{2}$/.test(input.value);
  input.setAttribute('aria-invalid', String(!ok));
  $('settings-reminder-error').hidden = ok;
  $('settings-reminder-error').textContent = ok ? '' : 'Pick a time, like 09:00';
  return ok ? input.value : null;
}

const formatNumber = n => String(n).replace('.', ',');

// Sends the morning prompt as a notification too, in case the window is
// behind others. Does nothing unless notifications were allowed. Never throws.
async function notify() {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const reg = await navigator.serviceWorker?.ready;
    if (!reg) return;
    await reg.showNotification('Did you bike to work today?', {
      tag: 'morning-prompt',
      icon: './icons/icon-192.png',
      actions: [{ action: 'yes', title: 'Yes' }, { action: 'no', title: 'No' }],
    });
  } catch { /* the overlay still works */ }
}

async function closeNotification() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    for (const n of (await reg?.getNotifications({ tag: 'morning-prompt' })) ?? []) n.close();
  } catch { /* nothing to close */ }
}

// The fill bookmark is built from the app's own files, for this app's address.
async function buildFillBookmark() {
  const link = $('fill-bookmark-link');
  $('app-version').textContent = `Version ${VERSION}`;
  try {
    const sources = await fetchBookmarkSources();
    const build = await sourceHash(sources);
    link.href = bookmarkUrl(sources, new URL('./', location.href).href, build);
    link.textContent = 'Fill ERPx';
    $('app-version').textContent = `Version ${VERSION} · ${build}`;
  } catch {
    link.removeAttribute('href');
    link.textContent = 'The fill bookmark could not be built offline. Try again when online.';
  }
}
on('fill-bookmark-link', 'click', e => e.preventDefault());

// Asks Edge to keep the app's data even when disk space runs low. Edge decides
// by itself and asks nothing; installed apps are usually allowed. Never throws.
async function keepStorage() {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

async function showStorageKept() {
  const kept = await keepStorage();
  $('storage-kept').textContent = kept
    ? 'Edge keeps your rides, also when disk space runs low.'
    : 'Edge may clear your rides when disk space runs low. Installing Pedal Pay as an app usually prevents that.';
}

// Asked once, from the Start button, so the browser accepts the request.
function askNotificationPermission() {
  try {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
  } catch { /* not supported */ }
}

on('setup-form', 'submit', e => {
  e.preventDefault();
  const kmPerRide = readSetupKm();
  if (kmPerRide === null) return;
  save({ ...state, kmPerRide });
  askNotificationPermission();
  showMain();
  refresh();
});

on('prompt-yes', 'click', () => answer(true));
on('prompt-no', 'click', () => answer(false));

on('scope-month', 'click', () => { if (scope !== 'month') nextTreat(); scope = 'month'; renderMain(); });
on('treat', 'click', () => { nextTreat(); renderMain(); });
on('scope-year', 'click', () => { scope = 'year'; renderMain(); });
on('month-prev', 'click', () => moveMonth(-1));
on('month-next', 'click', () => moveMonth(1));

on('calendar', 'click', e => {
  const b = e.target.closest('button.day');
  if (!b || b.disabled) return;
  const key = b.dataset.key;
  // Unmarking a past day makes it a missed day again, so fixing a slip never
  // breaks the streak; unmarking today is a real "No".
  if (state.answers[key] !== true) save(setAnswer(state, key, true));
  else if (key === today()) save(setAnswer(state, key, false));
  else save(clearAnswer(state, key));
  renderMain();
});

on('open-settings', 'click', () => {
  $('settings-km').value = formatNumber(state.kmPerRide);
  $('settings-rate').value = formatNumber(state.ratePerKm);
  $('settings-reminder').value = state.reminderTime;
  for (const f of ['km', 'reminder']) {
    $(`settings-${f}`).removeAttribute('aria-invalid');
    $(`settings-${f}-error`).hidden = true;
  }
  show('settings');
  buildFillBookmark();
  showStorageKept();
});
// Settings save each valid field as soon as it changes; a wrong value shows
// its message and the last good value stays. The rate per km is only shown:
// the fill bookmark reads it from ERPx.
function saveSettingsField(field) {
  if (field === 'reminder') {
    const reminderTime = readReminder();
    if (reminderTime) save({ ...state, reminderTime });
    return;
  }
  const name = 'kmPerRide';
  const input = $(`settings-${field}`);
  const error = $(`settings-${field}-error`);
  const value = parseDecimal(input.value);
  input.setAttribute('aria-invalid', String(value === null));
  error.hidden = value !== null;
  error.textContent = value === null ? 'Enter a number above 0, like 18 or 0,36' : '';
  if (value !== null) save({ ...state, [name]: value });
}
for (const field of ['km', 'reminder']) {
  on(`settings-${field}`, 'input', () => saveSettingsField(field));
}
on('settings-form', 'submit', e => e.preventDefault());
on('settings-close', 'click', () => { showMain(); refresh(); });

// The notification's Yes and No buttons answer through the service worker.
navigator.serviceWorker?.addEventListener('message', e => {
  if (e.data?.type === 'answer' && typeof e.data.ride === 'boolean' && needsPrompt(state, today())) {
    if ($('prompt').hidden) showPrompt();
    answer(e.data.ride);
  }
});
navigator.serviceWorker?.register('./sw.js').catch(() => {});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') refresh();
});
window.addEventListener('focus', refresh);
// Another window (the fill bookmark's small window) changed the data: use it.
window.addEventListener('storage', e => {
  if (e.key !== STORAGE_KEY) return;
  state = loadState(storage);
  if (!$('main').hidden) renderMain();
});
setInterval(refresh, 60 * 1000);

keepStorage();
if (isSetUp(state)) { showMain(); refresh(); } else show('setup');
