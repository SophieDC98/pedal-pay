import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { bookmarkUrl, sourceHash, BOOKMARK_FILES } from '../src/bookmark.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = fileURLToPath(new URL('..', import.meta.url));

// The app and the fake ERPx share one server but are two sites:
// http://localhost:PORT/ and http://127.0.0.1:PORT/.
let server, browser, appBase, erpBase, bookmarkCode, oldBookmarkCode;

const freePort = () => new Promise(resolve => {
  const s = createServer().listen(0, () => { const { port } = s.address(); s.close(() => resolve(port)); });
});

before(async () => {
  const port = await freePort();
  appBase = `http://localhost:${port}/`;
  erpBase = `http://127.0.0.1:${port}/`;
  server = spawn('python3', ['-m', 'http.server', String(port)], { cwd: root, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { await fetch(appBase); break; } catch { await new Promise(r => setTimeout(r, 100)); }
  }
  const sources = await Promise.all(BOOKMARK_FILES.map(f => readFile(new URL(`../${f}`, import.meta.url), 'utf8')));
  bookmarkCode = decodeURIComponent(bookmarkUrl(sources, appBase, await sourceHash(sources)).slice('javascript:'.length));
  oldBookmarkCode = decodeURIComponent(bookmarkUrl(sources, appBase, '').slice('javascript:'.length));
  browser = await chromium.launch({ channel: 'chromium' });
});

after(async () => {
  await browser?.close();
  server?.kill();
});

const ride = keys => Object.fromEntries(keys.map(k => [k, true]));
const stateWith = (answers, extra = {}) => JSON.stringify({
  version: 1, kmPerRide: 18, ratePerKm: 0.36, reminderTime: '09:00', allowedSites: [], answers, ...extra });

// A browser where the app holds these answers; the fake ERPx starts with a
// bike line on 3 November.
async function newContext(answers = { ...ride(['2026-11-03', '2026-11-16', '2026-11-17']), '2026-11-18': false }, extra, locale = 'en-GB') {
  const context = await browser.newContext({ serviceWorkers: 'block', locale });
  if (answers !== null) {
    await context.addInitScript(s => {
      if (location.hostname === 'localhost' && !localStorage.getItem('pedal-pay')) {
        localStorage.setItem('pedal-pay', s);
        localStorage.setItem('pedal-pay-today', '2026-11-18');
      }
    }, stateWith(answers, extra));
  }
  return context;
}

// Opens the fake ERPx, runs `before` there, clicks the bookmark and returns
// the ERPx page and the small Pedal Pay window.
async function clickBookmark(context, before) {
  let page = context.pages().find(p => p.url().startsWith(erpBase));
  if (!page) {
    page = await context.newPage();
    await page.goto(`${erpBase}e2e/fake-erpx.html`);
    if (before) await page.evaluate(before);
  }
  const popup = context.waitForEvent('page', { timeout: 5000 }).catch(() => null);
  await page.evaluate(code => { window.__pedalPayToday = '2026-11-18'; (0, eval)(code); }, bookmarkCode);
  return { page, popup: await popup };
}

// Clicks a button in the small window. Allow and Don't allow close that window
// straight away, which the test tool can report as a failed click; a window
// that closed after the click counts as clicked.
async function clickInPopup(popup, selector) {
  await popup.waitForSelector(`${selector}:not([disabled])`);
  await popup.click(selector, { noWaitAfter: true }).catch(err => { if (!popup.isClosed()) throw err; });
}

// Picks a month in the popup (the suggested one unless named, as 'YYYY-MM')
// and starts filling.
async function chooseMonth(page, month) {
  await page.waitForSelector('#pedal-pay-go');
  if (month) await page.click(`#pedal-pay-panel [data-month="${month}"]`);
  await page.click('#pedal-pay-go');
}

async function clickAndAllow(context, before, { choose = true } = {}) {
  const { page, popup } = await clickBookmark(context, before);
  await popup.waitForSelector('#handoff-ask:not([hidden])');
  await clickInPopup(popup, '#handoff-allow');
  if (choose) await chooseMonth(page);
  return page;
}

const message = page => page.textContent('#pedal-pay-message');
const status = page => page.textContent('#pedal-pay-status');
const doneWith = (page, text, timeout = 30000) => page.waitForSelector(`#pedal-pay-status:has-text("${text}")`, { timeout });
const lines = page => page.evaluate(() => window.fake.records.map(r =>
  `${new Date(r.data.expenseDate).getDate()}:${r.data.expenseType ?? '-'}:${r.data.quantity ?? '-'}`).sort((a, b) => parseInt(a) - parseInt(b)));
const storedSites = async context => {
  const p = await context.newPage();
  await p.goto(appBase + 'handoff.html');
  const sites = await p.evaluate(() => JSON.parse(localStorage.getItem('pedal-pay')).allowedSites);
  await p.close();
  return sites;
};

test('after Allow, the month\'s rides are added with a progress bar, and the popup closes', async () => {
  const context = await newContext();
  const { page, popup } = await clickBookmark(context);
  assert.ok(popup, 'the small window opened');
  await popup.waitForSelector('#handoff-ask:not([hidden])');
  assert.match(await popup.textContent('#handoff-host'), /127\.0\.0\.1/);
  await clickInPopup(popup, '#handoff-allow');
  await chooseMonth(page);

  await page.waitForSelector('#pedal-pay-progress');
  assert.match(await message(page), /Adding 2 days of November to ERPx/);
  assert.equal(await page.locator('#pedal-pay-panel .pp-road .pp-bike svg').count(), 1);
  assert.equal(await page.locator('#pedal-pay-panel .pp-finish').count(), 1);
  await doneWith(page, '2 added');
  assert.equal(await page.textContent('#pedal-pay-km'), '36 of 36 km');
  assert.deepEqual(await lines(page), ['3:FIETSVG:18', '16:FIETSVG:18', '17:FIETSVG:18']);
  assert.equal(await page.evaluate(() => window.fake.purpose.value), 'Fietsvergoeding november 2026');
  await page.waitForSelector('#pedal-pay-panel', { state: 'detached', timeout: 8000 });
  assert.deepEqual(await storedSites(context), [new URL(erpBase).origin]);

  // The second time there is no question, and nothing left to do.
  await clickBookmark(context);
  await chooseMonth(page);
  await doneWith(page, 'already up to date', 10000);
  await context.close();
});

test('bike lines that are not rides in the app are removed; other lines and the claim stay', async () => {
  const context = await newContext(ride(['2026-11-16']));
  const page = await clickAndAllow(context, () => {
    window.fake.records.push({ data: { expenseDate: new Date(2026, 10, 3), expenseType: 'TREIN' } });
  });
  await page.waitForSelector('#pedal-pay-progress');
  assert.match(await message(page), /Adding 1 day of November to ERPx · removing 1/);
  await doneWith(page, '1 removed');
  assert.deepEqual(await lines(page), ['3:TREIN:-', '16:FIETSVG:18']);
  assert.equal(await page.evaluate(() => window.fake.claimDeleted), false);
  await context.close();
});

test('Stop halts after the current day', async () => {
  const context = await newContext(ride(['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-09']));
  const page = await clickAndAllow(context, () => { window.fake.delay = 400; });
  await page.waitForSelector('#pedal-pay-stop');
  await page.click('#pedal-pay-stop');
  await doneWith(page, 'Stopped');
  const added = (await lines(page)).length - 1;
  assert.ok(added >= 0 && added < 5, `${added} days were added after Stop`);
  await context.close();
});

test('after an ERPx error it stops; clicking again adds only what is missing', async () => {
  const context = await newContext();
  const page = await clickAndAllow(context, () => { window.fake.failOnDay = 17; });
  await doneWith(page, 'Stopped at 2026-11-17');
  await page.evaluate(() => { window.fake.failOnDay = null; });
  await page.click('#pedal-pay-panel .pp-x');
  await clickBookmark(context);
  await chooseMonth(page);
  await doneWith(page, '1 added');
  assert.deepEqual(await lines(page), ['3:FIETSVG:18', '16:FIETSVG:18', '17:FIETSVG:18']);
  await context.close();
});

test('Don\'t allow explains what to do and adds nothing', async () => {
  const context = await newContext();
  const { page, popup } = await clickBookmark(context);
  await popup.waitForSelector('#handoff-ask:not([hidden])');
  await clickInPopup(popup, '#handoff-deny');
  await page.waitForSelector('#pedal-pay-message:has-text("chose not to share")');
  assert.equal(await page.locator('#pedal-pay-progress').count(), 0);
  assert.equal(await page.evaluate(() => window.fake.records.length), 1);
  assert.deepEqual(await storedSites(context), []);
  await context.close();
});

test('when the app is not set up, the popup says so and adds nothing', async () => {
  const context = await newContext(null);
  const { page, popup } = await clickBookmark(context);
  await popup.waitForSelector('#handoff-setup:not([hidden])');
  await page.waitForSelector('#pedal-pay-message:has-text("isn\'t set up")');
  assert.equal(await page.evaluate(() => window.fake.records.length), 1);
  await context.close();
});

test('without the expense claim open, nothing is added', async () => {
  const context = await newContext();
  const page = await clickAndAllow(context, () => { window.fake.noGrid = true; }, { choose: false });
  await page.waitForSelector('#pedal-pay-message:has-text("Open your expense claim")');
  assert.equal(await page.locator('#pedal-pay-progress').count(), 0);
  await context.close();
});

test('existing dates stored as text are recognised', async () => {
  const context = await newContext();
  const page = await clickAndAllow(context, () => {
    window.fake.records.push({ data: { expenseDate: '2026-11-17T00:00:00', expenseType: 'FIETSVG' } });
  });
  await doneWith(page, '1 added');
  assert.deepEqual(await lines(page), ['3:FIETSVG:18', '16:FIETSVG:18', '17:FIETSVG:-']);
  await context.close();
});

test('clicking the bookmark again closes the popup', async () => {
  const context = await newContext();
  const { page, popup } = await clickBookmark(context);
  await popup.waitForSelector('#handoff-ask:not([hidden])');
  await page.waitForSelector('#pedal-pay-panel');
  await page.evaluate(code => (0, eval)(code), bookmarkCode);
  assert.equal(await page.locator('#pedal-pay-panel').count(), 0);
  await context.close();
});

test('days are added as fast as ERPx is ready, and a slow ERPx is waited for', async () => {
  const six = ['2026-11-02', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-09', '2026-11-10'];
  const context = await newContext(ride(six));
  const page = await clickAndAllow(context, () => { window.fake.records.length = 0; });
  const started = Date.now();
  await doneWith(page, '6 added');
  const seconds = (Date.now() - started) / 1000;
  assert.ok(seconds < 6, `6 days took ${seconds}s (fixed waits took about 11s)`);
  await context.close();

  const slow = await newContext(ride(six.slice(0, 2)));
  const page2 = await clickAndAllow(slow, () => { window.fake.records.length = 0; window.fake.delay = 900; });
  await doneWith(page2, '2 added');
  assert.deepEqual(await lines(page2), ['2:FIETSVG:18', '4:FIETSVG:18']);
  await slow.close();
});

test('Allow cannot be clicked the instant the question appears', async () => {
  const context = await newContext();
  const { popup } = await clickBookmark(context);
  await popup.waitForSelector('#handoff-ask:not([hidden])');
  assert.equal(await popup.isDisabled('#handoff-allow'), true);
  await popup.waitForSelector('#handoff-allow:not([disabled])', { timeout: 3000 });
  await context.close();
});

test('the popup\'s font request does not tell Google the ERPx address', async () => {
  const context = await newContext();
  const { page } = await clickBookmark(context);
  await page.waitForSelector('#pedal-pay-panel');
  assert.equal(await page.getAttribute('link[href*="family=Poppins"]', 'referrerpolicy'), 'no-referrer');
  await context.close();
});

test('when ERPx fills in today\'s date after the category, the right date is put back', async () => {
  const context = await newContext(ride(['2026-11-04', '2026-11-05', '2026-11-06']));
  const page = await clickAndAllow(context, () => { window.fake.records.length = 0; window.fake.defaultsOnType = true; });
  await doneWith(page, '3 added');
  assert.deepEqual(await lines(page), ['4:FIETSVG:18', '5:FIETSVG:18', '6:FIETSVG:18']);
  await context.close();
});

test('an open app window saving its own changes does not forget an allowed site', async () => {
  const context = await newContext();
  const app = await context.newPage();
  await app.goto(appBase);
  await app.waitForSelector('#main:not([hidden])');
  const page = await clickAndAllow(context);
  await doneWith(page, '2 added');
  await page.waitForSelector('#pedal-pay-panel', { state: 'detached', timeout: 8000 });
  // Back in the app, which was open all along: mark a day.
  await app.bringToFront();
  await app.click('#calendar [data-key="2026-11-02"]');
  await page.bringToFront();
  const { popup } = await clickBookmark(context);
  await chooseMonth(page);
  await doneWith(page, '1 added');
  assert.ok(!popup || popup.isClosed() || await popup.isHidden('#handoff-ask').catch(() => true), 'asked again');
  await context.close();
});

test('the rate per km is read from the bike lines in ERPx and saved in the app', async () => {
  const context = await newContext();
  const page = await clickAndAllow(context);
  await doneWith(page, '2 added');
  const p = await context.newPage();
  await p.goto(appBase + 'handoff.html');
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('pedal-pay')).ratePerKm), 0.38);
  await context.close();
});

test('a site that is not allowed cannot change the rate', async () => {
  const context = await newContext();
  const { popup } = await clickBookmark(context);
  await popup.waitForSelector('#handoff-ask:not([hidden])');
  await clickInPopup(popup, '#handoff-deny');
  const p = await context.newPage();
  await p.goto(appBase + 'handoff.html');
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('pedal-pay')).ratePerKm), 0.36);
  await context.close();
});

test('on an existing claim with a summary table first, the expense lines are still used', async () => {
  const context = await newContext();
  const page = await clickAndAllow(context, () => { window.fake.existingClaim = true; window.fake.defaultsOnType = true; });
  await doneWith(page, '2 added');
  assert.deepEqual(await lines(page), ['3:FIETSVG:18', '16:FIETSVG:18', '17:FIETSVG:18']);
  await context.close();
});

test('an outdated bookmark fills nothing and says to drag it again', async () => {
  const context = await newContext();
  const page = await context.newPage();
  await page.goto(`${erpBase}e2e/fake-erpx.html`);
  const popupEvent = context.waitForEvent('page', { timeout: 5000 });
  await page.evaluate(code => { window.__pedalPayToday = '2026-11-18'; (0, eval)(code); }, oldBookmarkCode);
  const popup = await popupEvent;
  await popup.waitForSelector('#handoff-outdated:not([hidden])');
  await page.waitForSelector('#pedal-pay-message:has-text("out of date")');
  assert.equal(await page.evaluate(() => window.fake.records.length), 1);
  await context.close();
});

test('the popup asks which month: up to three months with rides, the suggested one picked', async () => {
  const context = await newContext({ ...ride(['2026-09-01', '2026-10-05', '2026-10-06', '2026-11-16', '2026-11-17']), '2026-08-03': true });
  const page = await clickAndAllow(context, null, { choose: false });
  await page.waitForSelector('#pedal-pay-go');
  const options = await page.$$eval('#pedal-pay-panel [data-month]', els => els.map(e => [e.dataset.month, e.getAttribute('aria-checked'), e.textContent.replace(/\s+/g, ' ').trim()]));
  assert.deepEqual(options, [
    ['2026-11', 'true', 'November 2026 2 rides · 36 km'],
    ['2026-10', 'false', 'October 2026 2 rides · 36 km'],
    ['2026-09', 'false', 'September 2026 1 ride · 18 km'],
  ]);
  assert.match(await page.textContent('#pedal-pay-go'), /Add November to ERPx/);
  await context.close();
});

test('choosing another month fills that month', async () => {
  const context = await newContext(ride(['2026-10-05', '2026-10-06', '2026-11-16']));
  const page = await clickAndAllow(context, () => { window.fake.records.length = 0; }, { choose: false });
  await chooseMonth(page, '2026-10');
  await doneWith(page, '2 added');
  assert.deepEqual(await lines(page), ['5:FIETSVG:18', '6:FIETSVG:18']);
  assert.equal(await page.evaluate(() => window.fake.purpose.value), 'Fietsvergoeding oktober 2026');
  await context.close();
});

test('without any rides in the app, the popup says so', async () => {
  const context = await newContext({ '2026-11-18': false });
  const page = await clickAndAllow(context, null, { choose: false });
  await page.waitForSelector('#pedal-pay-message:has-text("No rides")');
  assert.equal(await page.locator('#pedal-pay-go').count(), 0);
  await context.close();
});

test('pressing Space turns the fill wait into the cone-hop game', async () => {
  const context = await newContext(ride(['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-09']));
  const page = await clickAndAllow(context, () => { window.fake.delay = 250; });
  await page.waitForSelector('#pedal-pay-progress');
  // The normal road shows its bike until you choose to play.
  assert.equal(await page.locator('#pedal-pay-panel .pp-road .pp-bike svg').count(), 1);
  await page.locator('#pedal-pay-panel .pp-road').dispatchEvent('pointerdown');
  await page.waitForSelector('#pedal-pay-panel canvas.pp-canvas', { state: 'visible' });
  // The game never blocks the fill: the days still land in ERPx.
  await doneWith(page, 'added');
  assert.deepEqual(await lines(page), ['2:FIETSVG:18', '3:FIETSVG:18', '4:FIETSVG:18', '5:FIETSVG:18', '6:FIETSVG:18', '9:FIETSVG:18']);
  await context.close();
});

test('clicked on the wrong site, the bookmark warns and changes nothing', async () => {
  const context = await newContext();
  const page = await context.newPage();
  await page.goto('about:blank');
  // No Pedal Pay window should open.
  const popupSeen = context.waitForEvent('page', { timeout: 1500 }).then(() => true).catch(() => false);
  await page.evaluate(code => { (0, eval)(code); }, bookmarkCode);
  await page.waitForSelector('#pedal-pay-message:has-text("only works on your ERPx")');
  assert.equal(await popupSeen, false);
  await context.close();
});

test('the small window and the popup speak the app\'s language', async () => {
  const context = await newContext(undefined, { language: 'de' }, 'en-GB');
  const { page, popup } = await clickBookmark(context);
  await popup.waitForSelector('#handoff-ask:not([hidden])');
  assert.equal(await popup.textContent('#handoff-ask h1'), 'Ihre Fahrten mit ERPx teilen?');
  assert.equal(await popup.textContent('#handoff-allow'), 'Erlauben');
  await clickInPopup(popup, '#handoff-allow');
  await page.waitForSelector('#pedal-pay-go');
  assert.equal(await message(page), 'Welchen Monat möchten Sie hinzufügen?');
  assert.equal(await page.textContent('#pedal-pay-go'), 'November in ERPx hinzufügen');
  await chooseMonth(page);
  await doneWith(page, '2 hinzugefügt');
  // ERPx's own data stays Dutch, whatever the language.
  assert.equal(await page.evaluate(() => window.fake.purpose.value), 'Fietsvergoeding november 2026');
  await context.close();
});

test('before the app answers, the popup follows Edge\'s language', async () => {
  const context = await newContext(undefined, {}, 'nl-BE');
  const { page } = await clickBookmark(context);
  assert.equal(await message(page), 'Je ritten ophalen uit Pedal Pay…');
  await context.close();
});

// ---- The popup and its game feel right (Sophie: off to the side, jumps in size, laggy). ----
const sixDays = () => ride(['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-09']);

test('the popup opens in the middle of the page', async () => {
  const context = await newContext();
  const { page } = await clickBookmark(context);
  const box = await page.locator('#pedal-pay-panel').boundingBox();
  const width = await page.evaluate(() => window.innerWidth);
  assert.ok(Math.abs(box.x + box.width / 2 - width / 2) <= 2, `centre ${box.x + box.width / 2} vs ${width / 2}`);
  await context.close();
});

test('starting the game does not change the popup\'s size', async () => {
  const context = await newContext(sixDays());
  const page = await clickAndAllow(context, () => { window.fake.delay = 250; });
  await page.waitForSelector('#pedal-pay-progress');
  const before = await page.locator('#pedal-pay-panel').boundingBox();
  await page.locator('#pedal-pay-panel .pp-road').dispatchEvent('pointerdown');
  await page.waitForSelector('#pedal-pay-panel canvas.pp-canvas', { state: 'visible' });
  const after = await page.locator('#pedal-pay-panel').boundingBox();
  assert.deepEqual([after.width, after.height], [before.width, before.height]);
  await doneWith(page, 'added');
  await context.close();
});

test('Space hops even while ERPx has put the focus in its own field, and types nothing there', async () => {
  const context = await newContext(sixDays());
  const page = await clickAndAllow(context, () => { window.fake.delay = 250; window.fake.focusEditor = true; });
  await page.waitForSelector('#pedal-pay-progress');
  await page.locator('#pedal-pay-panel .pp-road').dispatchEvent('pointerdown');
  await page.waitForFunction(() => document.activeElement?.id === 'fake-editor');
  const hops = () => page.evaluate(() => Number(document.querySelector('#pedal-pay-panel canvas.pp-canvas').dataset.hops || 0));
  const first = await hops();
  for (let i = 0; i < 3; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(700); }
  assert.ok(await hops() >= first + 2, `hops ${first} → ${await hops()}`);
  assert.equal(await page.inputValue('#fake-editor'), '');
  await doneWith(page, 'added');
  await context.close();
});

test('filling asks ERPx for its fields sparingly, so the page stays smooth', async () => {
  const context = await newContext(sixDays());
  const page = await clickAndAllow(context, () => { window.fake.delay = 250; window.fake.queries = 0; });
  await doneWith(page, 'added', 60000);
  const perDay = await page.evaluate(() => window.fake.queries / 6);
  assert.ok(perDay <= 12, `${perDay.toFixed(1)} queries per day`);
  await context.close();
});

test('the game keeps running smoothly while ERPx is busy', async () => {
  const context = await newContext(sixDays());
  const page = await clickAndAllow(context, () => { window.fake.delay = 250; window.fake.queryCost = 6; });
  await page.waitForSelector('#pedal-pay-progress');
  await page.locator('#pedal-pay-panel .pp-road').dispatchEvent('pointerdown');
  const gaps = await page.evaluate(() => new Promise(resolve => {
    const gaps = []; let last = performance.now();
    const f = now => { gaps.push(now - last); last = now; if (gaps.length < 120) requestAnimationFrame(f); else resolve(gaps); };
    requestAnimationFrame(f);
  }));
  const slow = gaps.filter(g => g > 50).length;
  assert.ok(slow <= 3, `${slow} frames over 50 ms`);
  await doneWith(page, 'added');
  await context.close();
});
