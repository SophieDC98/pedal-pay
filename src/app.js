// Pedal Pay's screens. The only module that touches the page, storage and notifications.

import { toKey, fromKey, monthDays } from './dates.js';
import { STORAGE_KEY, loadState, saveState, setAnswer, clearAnswer, isSetUp, parseDecimal } from './store.js';
import { totals, monthlyTotals, streak, promptDue, needsPrompt, formatEuros, co2SavedKg, forestTrees, forestPraise } from './stats.js';
import { TREATS, SECRET_COUNT, secretLine, treatMessage } from './treats.js';
import { LOCALES, pickLanguage, tr } from './i18n.js';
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
const SMILE = '<svg width="22" height="11" viewBox="0 0 22 11" aria-hidden="true"><path d="M2 0a9 9 0 0 0 18 0" fill="none" stroke="#E00020" stroke-width="4"/></svg>';
const SAVED_MS = 900;

let state = loadState(storage);

// The language: the one chosen in Settings, otherwise Edge's. Dates follow it;
// money stays Belgian (€71,28) in every language.
let lang = 'en';
let monthName, monthShort, monthOnly, dayName;
const t = (key, values) => tr(lang, key, values);

function applyLanguage() {
  lang = pickLanguage(state.language, navigator.languages);
  const locale = LOCALES[lang];
  monthName = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' });
  monthShort = new Intl.DateTimeFormat(locale, { month: 'short' });
  monthOnly = new Intl.DateTimeFormat(locale, { month: 'long' });
  dayName = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' });
  document.documentElement.lang = lang;
  for (const node of document.querySelectorAll('[data-i18n]')) node.textContent = t(node.dataset.i18n);
  for (const node of document.querySelectorAll('[data-i18n-aria]')) node.setAttribute('aria-label', t(node.dataset.i18nAria));
}
applyLanguage();
let scope = 'month';
let shown = null; // { year, month0 } of the calendar
let lastDay = null; // the day the screens were last set up for
let savedTimer = null;
// Which VIVES treat the month's money is shown in; a new one on opening, on
// switching to this month and on a click, never by itself.
let treatIndex = Math.floor(Math.random() * TREATS.length);
let treatWay = Math.floor(Math.random() * 1000);
// About one treat in fourteen is a rare hidden line instead of a real price.
const rollSecret = () => (Math.random() < 1 / 14 ? Math.floor(Math.random() * SECRET_COUNT) : null);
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
const ridesText = n => t('rides', { n });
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
    ? t('earned_in_year', { year })
    : t('earned_in', { period: monthOnly.format(new Date(shown.year, shown.month0, 1)) });
  $('stat-km').textContent = kmText(sum.km);
  $('stat-rides').textContent = ridesText(sum.rides);

  $('treat').hidden = scope !== 'month';
  if (scope === 'month') renderTreat(sum.euros);
  $('year-chart').hidden = scope !== 'year';
  $('month-view').hidden = scope === 'year';
  if (scope === 'year') renderYear(year, todayKey);

  const n = streak(state, todayKey);
  $('stat-streak').innerHTML = `${SMILE}${escapeHtml(t('days_in_a_row', { n }))}`;
  $('stat-streak').hidden = n === 0 || scope !== 'month';

  $('month-label').textContent = monthName.format(new Date(shown.year, shown.month0, 1));
  // The month buttons name the month they go to, e.g. "‹ Oct" and "Dec ›".
  const prev = new Date(shown.year, shown.month0 - 1, 1);
  const next = new Date(shown.year, shown.month0 + 1, 1);
  $('month-prev').innerHTML = `<span class="chev" aria-hidden="true">‹</span> ${monthShort.format(prev)}`;
  $('month-next').innerHTML = `${monthShort.format(next)} <span class="chev" aria-hidden="true">›</span>`;
  $('month-prev').setAttribute('aria-label', t('prev_month', { month: monthName.format(prev) }));
  $('month-next').setAttribute('aria-label', t('next_month', { month: monthName.format(next) }));
  renderCalendar(todayKey);
}

function renderTreat(euros) {
  const { text, highlight } = (treatSecret !== null && euros > 0)
    ? secretLine(treatSecret, lang)
    : treatMessage(euros, TREATS[treatIndex], treatWay, lang);
  const at = text.indexOf(highlight);
  $('treat').innerHTML = `${escapeHtml(text.slice(0, at))}<b>${escapeHtml(highlight)}</b>${escapeHtml(text.slice(at + highlight.length))}`
    + `<span class="next">${escapeHtml(t('click_for_another'))}</span>`;
}

function nextTreat() {
  treatIndex = (treatIndex + 1) % TREATS.length;
  treatWay = Math.floor(Math.random() * 1000);
  treatSecret = rollSecret();
}

// Twelve columns: this month red, the others grey as context, future months
// dashed. Each column says its amount when hovered or focused, and a hidden
// table gives screen readers the same numbers.
// ---- The CO2 forest under the year chart (see docs/adr/look.md). The trees
// are cosmetic; the caption carries the same numbers for screen readers. ----
const SVGNS = 'http://www.w3.org/2000/svg';
const TREE_KINDS = ['G', 'I', 'B'];
const F_RED = '#E00020', F_PALE = '#EC8B99', F_DARK = '#7A0014', F_PALEDARK = '#AE5560';
const fel = (tag, attrs) => { const n = document.createElementNS(SVGNS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
const fcirc = (x, y, r, f) => fel('circle', { cx: x, cy: y, r, fill: f });
const frect = (x, y, w, h) => fel('rect', { x, y, width: w, height: h, rx: 1.3, fill: 'var(--ink)' });
const fpath = d => fel('path', { d, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 3.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
const TREE_DRAW = {
  G(g, c) { g.append(fpath('M0,0 L0,-15 M0,-10 L-6,-18 M0,-12 L6,-20'));
    [[-9, -24, 8], [9, -24, 8], [0, -30, 11], [-5, -19, 7], [6, -20, 7], [0, -20, 8]].forEach(([x, y, r]) => g.append(fcirc(x, y, r, c.red))); },
  I(g, c) { g.append(frect(-1.6, -18, 3.2, 18));
    [[0, -30, 10], [-6, -24, 7], [6, -24, 7], [0, -38, 7]].forEach(([x, y, r]) => g.append(fcirc(x, y, r, c.red))); },
  B(g, c) { g.append(frect(-2, -7, 4, 7));
    [[7, -9, 5], [5, -18, 5], [3, -26, 4]].forEach(([x, y, r]) => g.append(fcirc(x, y, r, c.dark)));
    [[-9, -10, 6], [-3, -12, 7], [3, -12, 7], [9, -10, 6], [0, -9, 6], [-6, -19, 6], [0, -21, 7], [6, -19, 6], [-3, -27, 5], [3, -27, 5], [0, -31, 5]].forEach(([x, y, r]) => g.append(fcirc(x, y, r, c.red))); },
};
const lerpHex = (a, b, t) => {
  const ah = parseInt(a.slice(1), 16), bh = parseInt(b.slice(1), 16);
  const mix = s => Math.round((ah >> s & 255) + (((bh >> s & 255) - (ah >> s & 255)) * t));
  return '#' + ((1 << 24) + (mix(16) << 16) + (mix(8) << 8) + mix(0)).toString(16).slice(1);
};
// A fixed, seeded layout: trees keep their spot, and any prefix of it is spread
// evenly across the width (golden-ratio x) with a range of depths.
const FOREST_MAX = 26, F_YMIN = 58, F_YMAX = 120;
const forestRng = (() => { let a = 12; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })();
const FOREST_SLOTS = Array.from({ length: FOREST_MAX }, (_, i) => {
  const y = F_YMIN + forestRng() * (F_YMAX - F_YMIN), depth = (y - F_YMIN) / (F_YMAX - F_YMIN), fade = Math.pow(1 - depth, 1.4) * 0.55;
  return { x: ((i * 0.61803398875) % 1) * 296 + 12, y, scale: 0.52 + depth * 0.6 + forestRng() * 0.1,
    red: lerpHex(F_RED, F_PALE, fade), dark: lerpHex(F_DARK, F_PALEDARK, fade), op: (0.84 + depth * 0.16).toFixed(2), kind: TREE_KINDS[Math.floor(forestRng() * 3)] };
});
function makeTreeEl(slot) {
  const g = fel('g', { transform: `translate(${slot.x.toFixed(1)} ${slot.y.toFixed(1)})`, opacity: slot.op });
  const inner = fel('g', {});
  g.append(inner);
  TREE_DRAW[slot.kind](inner, slot);
  return { g, inner };
}
function popTree(inner, target) {
  const start = performance.now(), dur = 380, c1 = 1.70158, c3 = c1 + 1, ease = p => 1 + c3 * (p - 1) ** 3 + c1 * (p - 1) ** 2;
  (function f(now) { const p = Math.min(1, (now - start) / dur); inner.setAttribute('transform', `scale(${(target * ease(p)).toFixed(3)})`); if (p < 1) requestAnimationFrame(f); })(start);
}
let forestTimers = [];
let forestAnimate = false;

// Optional low-poly 3D forest (src/forest3d.js), mounted over the SVG when
// WebGL is available; the SVG stays as the guaranteed fallback. 'pedal-pay-no3d'
// in storage forces the flat forest (used by the tests).
let forest3dCanvas = null;
let forest3dHandle = null;
function webglSupported() {
  try { const c = document.createElement('canvas'); return Boolean(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl'))); }
  catch { return false; }
}
function want3d() {
  try { if (localStorage.getItem('pedal-pay-no3d')) return false; } catch { /* storage blocked */ }
  return webglSupported();
}
function destroy3d() {
  try { forest3dHandle?.destroy(); } catch { /* best effort */ }
  forest3dHandle = null;
  forest3dCanvas?.remove();
  forest3dCanvas = null;
  $('year-chart')?.classList.remove('has3d');
}
async function upgrade3d(n, container) {
  if (!want3d() || !container) return;                 // flat SVG stays
  if (!forest3dCanvas) {
    forest3dCanvas = document.createElement('canvas');
    forest3dCanvas.className = 'forest3d';
    forest3dCanvas.setAttribute('aria-hidden', 'true');
  }
  container.append(forest3dCanvas);                    // the WebGL context persists across re-renders
  container.classList.add('has3d');
  try {
    if (forest3dHandle) { forest3dHandle.update(n); return; }
    const mod = await import('./forest3d.js');
    if (!container.isConnected) return;                // left the year view while loading
    forest3dHandle = await mod.mount(forest3dCanvas, { trees: n });
  } catch {
    destroy3d();                                       // any failure → flat SVG
  }
}
function renderForest(n, animate) {
  const g = $('year-forest');
  if (!g) return;
  forestTimers.forEach(clearTimeout);
  forestTimers = [];
  g.replaceChildren();
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Show a spread of depths, drawn far-to-near so the pale ones sit behind.
  const seq = Array.from({ length: Math.min(n, FOREST_MAX) }, (_, i) => i).sort((a, b) => FOREST_SLOTS[a].y - FOREST_SLOTS[b].y);
  seq.forEach((si, k) => {
    const place = () => {
      const { g: tg, inner } = makeTreeEl(FOREST_SLOTS[si]);
      if (animate && !reduce) { inner.setAttribute('transform', 'scale(0)'); g.append(tg); popTree(inner, FOREST_SLOTS[si].scale); }
      else { inner.setAttribute('transform', `scale(${FOREST_SLOTS[si].scale})`); g.append(tg); }
    };
    if (animate && !reduce) forestTimers.push(setTimeout(place, 120 + k * 90));
    else place();
  });
}

function renderYear(year, todayKey) {
  const months = monthlyTotals(state, year);
  const now = fromKey(todayKey);
  const nowMonth = now.getFullYear() === year ? now.getMonth() : 11;
  const future = i => now.getFullYear() === year && i > now.getMonth();
  const max = Math.max(1, ...months.map(m => m.euros));
  const names = months.map((_, i) => monthOnly.format(new Date(year, i, 1)));
  const cols = months.map((m, i) => {
    const aria = future(i) ? `${names[i]}: ${t('still_to_come')}` : t('col_aria', { month: names[i], euros: formatEuros(m.euros), km: kmText(m.km) });
    const tip = future(i) ? `${escapeHtml(names[i])}<br>${escapeHtml(t('still_to_come'))}` : `${escapeHtml(names[i])}<br>${escapeHtml(formatEuros(m.euros))} · ${kmText(m.km)} km`;
    const height = future(i) ? 6 : Math.max(m.euros > 0 ? 4 : 1, Math.round(m.euros / max * 90));
    const value = i === nowMonth ? `<span class="val" style="bottom:${height + 4}px">${formatEuros(m.euros)}</span>` : '';
    const cls = `col${i === nowMonth ? ' now' : ''}${future(i) ? ' fut' : ''}`;
    return `<div class="${cls}" tabindex="0" aria-label="${escapeHtml(aria)}">${value}`
      + `<div class="barcol" style="height:${height}px"></div><div class="tip" aria-hidden="true">${tip}</div></div>`;
  }).join('');
  const letters = names.map(name => name.charAt(0).toUpperCase()).map((l, i) => `<span${i === nowMonth ? ' class="now"' : ''}>${l}</span>`).join('');
  const rows = months.map((m, i) => `<tr><th>${names[i]}</th><td>${future(i) ? escapeHtml(t('still_to_come')) : formatEuros(m.euros)}</td></tr>`).join('');
  const totalKm = Math.round(months.reduce((a, m) => a + m.km, 0) * 100) / 100;
  const kg = co2SavedKg(totalKm);
  const n = forestTrees(kg);
  const caption = n > 0
    ? `<b>${escapeHtml(forestPraise(n, lang))}</b> ${escapeHtml(t('forest_caption', { kg, n }))}`
    : `<b>${escapeHtml(t('forest_start'))}</b>`;
  $('year-chart').innerHTML = `<h2>${escapeHtml(t('your_bike_year'))}</h2><div class="cols">${cols}</div>`
    + `<div class="months" aria-hidden="true">${letters}</div>`
    + `<p class="likeness">${caption}</p>`
    + `<svg class="forest" viewBox="0 0 320 128" preserveAspectRatio="none" aria-hidden="true"><g id="year-forest"></g></svg>`
    + `<table class="sr"><caption>${escapeHtml(t('money_table', { year }))}</caption>${rows}</table>`;
  const animate = forestAnimate;
  forestAnimate = false;
  renderForest(n, animate);
  upgrade3d(n, $('year-chart'));
}

function renderCalendar(todayKey) {
  const cal = $('calendar');
  cal.replaceChildren();
  for (const w of t('weekdays')) {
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
    b.setAttribute('aria-label', `${d.day} ${monthName.format(fromKey(d.key))}${ride ? t('day_ride') : ''}`);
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
  error.textContent = value === null ? t('error_km') : '';
  return value;
}

function readReminder() {
  const input = $('settings-reminder');
  const ok = /^\d{2}:\d{2}$/.test(input.value);
  input.setAttribute('aria-invalid', String(!ok));
  $('settings-reminder-error').hidden = ok;
  $('settings-reminder-error').textContent = ok ? '' : t('error_time');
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
    await reg.showNotification(t('notify_title'), {
      tag: 'morning-prompt',
      icon: './icons/icon-192.png',
      lang,
      actions: [{ action: 'yes', title: t('yes') }, { action: 'no', title: t('no') }],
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
  $('app-version').textContent = t('version', { v: VERSION });
  try {
    const sources = await fetchBookmarkSources();
    const build = await sourceHash(sources);
    link.href = bookmarkUrl(sources, new URL('./', location.href).href, build);
    link.textContent = t('bookmark_name');
    $('app-version').textContent = `${t('version', { v: VERSION })} · ${build}`;
  } catch {
    link.removeAttribute('href');
    link.textContent = t('bookmark_offline');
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
    ? ''
    : t('storage_may_clear');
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

on('scope-month', 'click', () => { if (scope !== 'month') nextTreat(); scope = 'month'; destroy3d(); renderMain(); });
on('treat', 'click', () => { nextTreat(); renderMain(); });
on('scope-year', 'click', () => { scope = 'year'; forestAnimate = true; renderMain(); });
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
  $('settings-language').value = state.language || 'auto';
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
  error.textContent = value === null ? t('error_km') : '';
  if (value !== null) save({ ...state, [name]: value });
}
for (const field of ['km', 'reminder']) {
  on(`settings-${field}`, 'input', () => saveSettingsField(field));
}
// A new language shows at once, on every screen and in the fill popup.
on('settings-language', 'change', () => {
  const value = $('settings-language').value;
  save({ ...state, language: value === 'auto' ? null : value });
  applyLanguage();
  for (const f of ['km', 'reminder']) {
    if (!$(`settings-${f}-error`).hidden) saveSettingsField(f);
  }
  buildFillBookmark();
  showStorageKept();
});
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
  applyLanguage();
  if (!$('main').hidden) renderMain();
});
setInterval(refresh, 60 * 1000);

keepStorage();
if (isSetUp(state)) { showMain(); refresh(); } else show('setup');
