// The fill bookmark. Runs inside ERPx, bundled with src/dates.js,
// src/fill-logic.js and src/i18n.js; PEDAL_PAY_URL is set by the bookmark. It makes one month
// in ERPx match the app and shows its progress in a small popup.
// The ERPx automation is the colleague's script, reused with their consent.

const PANEL_ID = 'pedal-pay-panel';
const STYLE_ID = 'pedal-pay-style';
// The popup speaks the app's language, which the small window sends along with
// the rides; until then it follows Edge's.
let LANG = pickLanguage(null, navigator.languages);
const T = (key, values) => tr(LANG, key, values);
const monthNameOf = date => new Intl.DateTimeFormat(LOCALES[LANG], { month: 'long' }).format(date);
const monthYearOf = date => new Intl.DateTimeFormat(LOCALES[LANG], { month: 'long', year: 'numeric' }).format(date);

// A plain outline bike riding to the right; it takes the text colour.
const RIDER = '<svg viewBox="8 18 50 34" width="38" height="26" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">'
  + '<circle cx="18" cy="40" r="9"/><circle cx="46" cy="40" r="9"/><path d="M18 40 27 27h13l5 13M27 27l4 13H18M31 40l9-13M24 22h6M40 27l-2-6h5"/></g></svg>';

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/////////////////////////////////////////////////////////////
// ERPx (from the colleague's script)
/////////////////////////////////////////////////////////////

// The table of expense lines. An existing claim shows its summary table
// (expenseOverviewPaneldetails) first, so pick the lines table by name.
function expenseGrid() {
  const grids = Ext.ComponentQuery.query('grid');
  return grids.find(g => g.u4Id === 'expenseLinesGrid') || grids[0];
}

const ERPx = {
  addExpenseLine() {
    document.querySelector('[data-u4id="addExpenseLine"]').click();
  },
  selectExpenseType(editor, code) {
    editor.select(editor.getStore().findRecord('value', code));
  },
  setDate(editor, date) {
    editor.setValue(date);
  },
  setQuantity(editor, km) {
    editor.setValue(km);
    editor.triggerBlur?.();
  },
  commit(grid) {
    grid.editingPlugin?.completeEdit();
  },
  // Throws when the expense grid is not there; skips a line it cannot read.
  existingDates() {
    const grid = expenseGrid();
    if (!grid) throw new Error('no expense grid');
    const dates = new Set();
    grid.getStore().each(record => {
      const raw = record.get('expenseDate');
      if (!raw || !isBikeLine(record.get('expenseType'))) return;
      const date = raw instanceof Date ? raw : new Date(raw);
      if (!Number.isNaN(date.getTime())) dates.add(toKey(date));
    });
    return dates;
  },
  // The km and amount of each bike allowance line, to work out the rate per km.
  bikeLineAmounts() {
    const lines = [];
    expenseGrid()?.getStore().each(record => {
      if (!isBikeLine(record.get('expenseType'))) return;
      lines.push({ quantity: record.get('quantity'), amount: record.get('amountValue') ?? record.get('localValue') });
    });
    return lines;
  },
  setTravelPurpose(text) {
    const field = Ext.ComponentQuery.query('textfield').find(x => x.u4Id === 'travelPurpose');
    field?.setValue(text);
  },
};

// A line counts as a bike allowance line when its type says so. A line with no
// readable type counts too, so an unknown ERPx field never leads to duplicates.
function isBikeLine(type) {
  if (type === undefined || type === null || type === '') return true;
  return type === 'FIETSVG' || /fiets/i.test(String(type));
}

// Removes the bike allowance line of one day: select that row, press
// "Kosten verwijderen" (u4Id deleteExpenseLine) and confirm. Never use the
// button with u4Id "delete": that one deletes the whole expense claim.
async function removeBikeLine(key) {
  const grid = expenseGrid();
  const store = grid.getStore();
  let target = null;
  store.each(record => {
    const raw = record.get('expenseDate');
    const date = raw instanceof Date ? raw : new Date(raw);
    if (!target && !Number.isNaN(date.getTime()) && toKey(date) === key && isBikeLine(record.get('expenseType'))) target = record;
  });
  if (!target) return; // already gone
  const selection = grid.getSelectionModel();
  selection.select(target, false);
  await sleep(300);
  const selected = selection.getSelection();
  if (selected.length !== 1 || selected[0] !== target) throw new Error('could not select that line');
  document.querySelector('[data-u4id="deleteExpenseLine"]').click();
  await sleep(400);
  const confirm = Ext.ComponentQuery.query('button').find(b => (b.itemId === 'yes' || b.itemId === 'ok') && b.isVisible?.());
  if (confirm) {
    confirm.el?.dom?.click();
    await sleep(400);
  }
  let stillThere = false;
  store.each(record => { if (record === target) stillThere = true; });
  if (stillThere) throw new Error('ERPx did not remove the line');
}

// Waits until check() holds, looking every 40 ms, so ERPx sets the pace
// instead of fixed pauses. Throws when ERPx takes too long.
async function waitUntil(check, what, timeoutMs = 10000) {
  const start = Date.now();
  for (;;) {
    let ok = false;
    try { ok = Boolean(check()); } catch { ok = false; }
    if (ok) return;
    if (Date.now() - start > timeoutMs) throw new Error(`ERPx did not ${what} in time`);
    await sleep(40);
  }
}

const editorField = (xtype, name) => Ext.ComponentQuery.query(xtype).find(x => x.name === name);
const isShown = c => Boolean(c) && (c.isVisible ? c.isVisible() : true);
function sameDay(value, key) {
  if (!value) return false;
  const date = value instanceof Date ? value : new Date(value);
  return !Number.isNaN(date.getTime()) && toKey(date) === key;
}
function hasBikeLine(grid, key) {
  let found = false;
  grid.getStore().each(r => {
    if (sameDay(r.get('expenseDate'), key) && isBikeLine(r.get('expenseType'))) found = true;
  });
  return found;
}

// Sets a value and makes sure it stays: ERPx fills in defaults a moment after
// choosing the category (the date becomes today), so a value that gets
// overwritten is set again. It must hold for holdMs before going on.
async function setAndHold(set, holds, what, holdMs, timeoutMs = 10000) {
  const start = Date.now();
  let since = null;
  set();
  for (;;) {
    let ok = false;
    try { ok = Boolean(holds()); } catch { ok = false; }
    if (ok) {
      if (since === null) since = Date.now();
      if (Date.now() - since >= holdMs) return;
    } else {
      since = null;
      set();
    }
    if (Date.now() - start > timeoutMs) throw new Error(`ERPx did not keep the ${what}`);
    await sleep(40);
  }
}

// Adds one bike allowance line, waiting for ERPx after every step, then
// checks the line was saved with this date. The row editor's fields are looked
// up once the line is open: searching ERPx's thousands of components on every
// check made the page stutter.
async function createBikeExpense(grid, key, km) {
  ERPx.addExpenseLine();
  let type = null;
  await waitUntil(() => {
    if (grid.editingPlugin?.editing === false) return false;
    type = type || editorField('combobox', 'expenseType');
    return isShown(type);
  }, 'open a new line');
  const date = editorField('datefield', 'expenseDate');
  const quantity = editorField('numberfield', 'quantity');
  await setAndHold(
    () => ERPx.selectExpenseType(type, 'FIETSVG'),
    () => { const v = type.getValue?.(); return v === undefined || v === 'FIETSVG'; },
    'category', 400); // long enough for ERPx's defaults to arrive
  await setAndHold(
    () => ERPx.setDate(date, fromKey(key)),
    () => !date.getValue || sameDay(date.getValue(), key),
    'date', 150);
  await setAndHold(
    () => ERPx.setQuantity(quantity, km),
    () => !quantity.getValue || Number(quantity.getValue()) === Number(km),
    'km', 150);
  // The date once more: a late default must not slip through while the km were set.
  await setAndHold(
    () => ERPx.setDate(date, fromKey(key)),
    () => !date.getValue || sameDay(date.getValue(), key),
    'date', 0);
  ERPx.commit(grid);
  await waitUntil(() => !grid.editingPlugin?.editing && hasBikeLine(grid, key), 'save the line');
}

/////////////////////////////////////////////////////////////
// Getting the rides from the app
/////////////////////////////////////////////////////////////

const KEY = /^\d{4}-\d{2}-\d{2}$/;

// Resolves with { rides, kmPerRide, today }, or { refused } saying why there
// are none: 'refused', 'not-set-up' or 'no-answer'.
function requestRides() {
  return new Promise(resolve => {
    const appOrigin = new URL(PEDAL_PAY_URL).origin;
    let settled = false;
    let win = null;
    const finish = value => {
      if (settled) return;
      settled = true;
      window.removeEventListener('message', onMessage);
      clearTimeout(timer);
      clearInterval(poll);
      resolve(value);
    };
    function onMessage(e) {
      if (e.origin !== appOrigin || (win && e.source !== win)) return;
      const data = e.data || {};
      if (LANGUAGES[data.lang]) LANG = data.lang;
      if (data.type === 'pedal-pay-ready') {
        // Along with the request goes the rate per km ERPx pays, so the app's
        // amounts match; the app keeps it only for an allowed site.
        let ratePerKm = null;
        try { ratePerKm = rateFromLines(ERPx.bikeLineAmounts()); } catch { ratePerKm = null; }
        e.source.postMessage({ type: 'pedal-pay-request', ratePerKm, build: PEDAL_PAY_BUILD }, appOrigin);
      } else if (data.type === 'pedal-pay-rides' && Array.isArray(data.rides)) {
        finish({
          rides: data.rides.filter(k => KEY.test(k)),
          kmPerRide: Number(data.kmPerRide) > 0 ? Number(data.kmPerRide) : null,
          today: KEY.test(data.today) ? data.today : null,
        });
      } else if (data.type === 'pedal-pay-refused') {
        finish({ refused: ['not-set-up', 'outdated'].includes(data.reason) ? data.reason : 'refused' });
      }
    }
    window.addEventListener('message', onMessage);
    const timer = setTimeout(() => finish({ refused: 'no-answer' }), 120000);
    // A closed window without an answer means no rides.
    const poll = setInterval(() => {
      if (win && win.closed) setTimeout(() => finish({ refused: 'no-answer' }), 400);
    }, 500);
    try {
      win = window.open(`${PEDAL_PAY_URL}handoff.html`, 'pedal-pay-handoff', 'popup,width=460,height=360');
    } catch { win = null; }
    if (!win) finish({ refused: 'no-answer' });
  });
}

const WHY_NOT = {
  'refused': 'why_refused',
  'not-set-up': 'why_not_set_up',
  'outdated': 'why_outdated',
  'no-answer': 'why_no_answer',
};

/////////////////////////////////////////////////////////////
// The popup, in the VIVES house style
/////////////////////////////////////////////////////////////

const STYLE = `
#${PANEL_ID}{--pp-bg:#FFFFFF;--pp-ink:#1E1E1E;--pp-muted:#666666;--pp-line:#CCCCCC;--pp-red:#E00020;--pp-track:#999999;
  position:fixed;top:12vh;left:0;right:0;margin:0 auto;z-index:999999;width:360px;max-width:calc(100vw - 40px);max-height:calc(88vh - 16px);overflow:auto;
  background:var(--pp-bg);color:var(--pp-ink);border:1px solid #1E1E1E;font:15px/1.5 "Poppins",Arial,sans-serif;font-variant-numeric:tabular-nums}
@media (prefers-color-scheme: dark){#${PANEL_ID}{--pp-bg:#1E1E1E;--pp-ink:#FFFFFF;--pp-muted:#CCCCCC;--pp-line:#333333;--pp-track:#666666;border-color:#666666}}
#${PANEL_ID} *{box-sizing:border-box;font:inherit;color:inherit}
#${PANEL_ID} .pp-bar{display:flex;align-items:center;justify-content:space-between;padding:10px 16px;background:#1E1E1E;color:#FFFFFF;font-weight:700;cursor:move}
@media (prefers-color-scheme: dark){#${PANEL_ID} .pp-bar{border-bottom:1px solid #333333}}
#${PANEL_ID} .pp-bar i{font-style:normal;color:#E00020}
#${PANEL_ID} button{cursor:pointer;border:0;background:none;padding:0;border-radius:0}
#${PANEL_ID} button:focus-visible{outline:3px solid var(--pp-ink);outline-offset:2px}
#${PANEL_ID} .pp-bar button:focus-visible{outline-color:#FFFFFF}
#${PANEL_ID} .pp-x{font-size:18px;line-height:1;padding:4px 6px;font-weight:400}
#${PANEL_ID} .pp-body{padding:16px;display:flex;flex-direction:column;gap:10px}
#${PANEL_ID} .pp-message{margin:0;font-weight:600;font-size:16px}
#${PANEL_ID} .pp-opt{display:flex;align-items:center;gap:12px;width:100%;min-height:44px;padding:8px 0;border-bottom:1px solid var(--pp-line);text-align:left}
#${PANEL_ID} .pp-opt:last-child{border-bottom:0}
#${PANEL_ID} .pp-radio{width:18px;height:18px;border-radius:50%;border:2px solid var(--pp-ink);flex:none;position:relative}
#${PANEL_ID} .pp-opt[aria-checked="true"] .pp-radio::after{content:"";position:absolute;inset:3px;border-radius:50%;background:var(--pp-red)}
#${PANEL_ID} .pp-opt b{flex:1;font-weight:600}
#${PANEL_ID} .pp-opt small,#${PANEL_ID} .pp-fine,#${PANEL_ID} .pp-row{font-family:"Barlow Condensed","Arial Narrow",sans-serif;color:var(--pp-muted)}
#${PANEL_ID} .pp-opt small{font-size:15px}
#${PANEL_ID} .pp-go{width:100%;min-height:42px;margin-top:4px;background:#E00020;border:2px solid #E00020;color:#FFFFFF;font-weight:600}
#${PANEL_ID} .pp-fine{margin:0;font-size:14px}
#${PANEL_ID} .pp-road{position:relative;height:40px}
#${PANEL_ID} .pp-road.pp-playable{height:150px;cursor:pointer}
#${PANEL_ID} .pp-hint{position:absolute;left:0;right:0;top:38%;text-align:center;font-family:"Barlow Condensed","Arial Narrow",sans-serif;font-size:15px;color:var(--pp-muted)}
#${PANEL_ID} .pp-line{position:absolute;left:0;right:22px;bottom:9px;height:2px;background:var(--pp-track)}
#${PANEL_ID} .pp-fill{position:absolute;left:0;bottom:7px;height:6px;width:0;background:#E00020;transition:width .3s ease}
#${PANEL_ID} .pp-finish{position:absolute;right:0;bottom:4px;width:22px;height:11px;border:4px solid #E00020;border-top:0;border-radius:0 0 11px 11px}
#${PANEL_ID} .pp-bike{position:absolute;bottom:10px;left:0;transform:translateX(-50%);line-height:0;transition:left .3s ease}
#${PANEL_ID} .pp-row{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:16px}
#${PANEL_ID} .pp-row b{font-family:"Poppins",Arial,sans-serif;font-weight:600;color:var(--pp-ink)}
#${PANEL_ID} .pp-stop{min-height:42px;padding:6px 18px;border:2px solid var(--pp-ink);font-weight:600;font-family:"Poppins",Arial,sans-serif;color:var(--pp-ink)}
#${PANEL_ID} .pp-stop:disabled{opacity:.5;cursor:default}
#${PANEL_ID} .pp-status{margin:0;font-weight:600}
#${PANEL_ID} .pp-canvas{display:block;width:100%;height:150px;touch-action:manipulation}
#${PANEL_ID} .pp-message.pp-gag{color:#FFFFFF;background:#E00020;padding:8px 11px;font-size:17px;line-height:1.3}
#${PANEL_ID} .pp-message.pp-gag small{display:block;margin-top:4px;font-family:"Barlow Condensed","Arial Narrow",sans-serif;font-weight:400;font-size:12.5px;opacity:.85}
#${PANEL_ID} .pp-message.pp-won{font-weight:400}
#${PANEL_ID} .pp-message.pp-won b{font-weight:700}
@media (prefers-reduced-motion: reduce){#${PANEL_ID} .pp-fill,#${PANEL_ID} .pp-bike{transition:none}}
`;

function closePanel() {
  document.getElementById(PANEL_ID)?.remove();
  document.getElementById(STYLE_ID)?.remove();
}

// An optional hop game laid over the progress road. Pressing Space or tapping
// the road turns the wait into a one-go dodging game: hop the cones until the
// fill finishes. It is purely cosmetic — it reads the real progress through
// getDone() and never calls ERPx or touches the fill loop, and it bows out for
// reduced motion. Everything is guarded so it can never throw into the fill.
function attachGame({ road, totalDays, getDone, monthName }) {
  const panel = document.getElementById(PANEL_ID);
  const cs = getComputedStyle(panel);
  const INK = cs.getPropertyValue('--pp-ink').trim() || '#1E1E1E';
  const TRACK = cs.getPropertyValue('--pp-track').trim() || '#999999';
  const RED = '#E00020';
  const canvas = el('canvas', { class: 'pp-canvas', 'aria-hidden': 'true' });
  canvas.style.display = 'none';
  road.after(canvas);
  const ctx = canvas.getContext('2d');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let started = false, failed = false, stopped = false, last = 0;
  let W = 0, H = 150, dpr = 1, shown = 0, y = 0, vy = 0, onGround = true;
  let obstacles = [], spawn = 130, confetti = [], ac = null;
  const alive = () => Boolean(document.getElementById(PANEL_ID));
  const groundY = () => H - 10; // the same height as the road before the game starts
  const slideX = p => 18 + (W - 100) * p;
  const real = () => Math.max(0, Math.min(1, (Number(getDone()) || 0) / (totalDays || 1)));
  const message = () => document.getElementById('pedal-pay-message');
  let hops = 0, acc = 0;
  const STEP = 1 / 120;
  if (!reduce) {
    road.classList.add('pp-playable');
    road.append(el('span', { class: 'pp-hint', 'aria-hidden': 'true' }, T('play_hint')));
  }

  function size() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth || 300; H = 150;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function tone(f, s, d, type, g) {
    const o = ac.createOscillator(), gain = ac.createGain();
    o.type = type; o.frequency.value = f; o.connect(gain); gain.connect(ac.destination);
    gain.gain.setValueAtTime(0.0001, ac.currentTime + s);
    gain.gain.exponentialRampToValueAtTime(g, ac.currentTime + s + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + s + d);
    o.start(ac.currentTime + s); o.stop(ac.currentTime + s + d + 0.02);
  }
  const audio = () => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); } catch { ac = null; } return ac; };
  const bell = () => { if (audio()) try { tone(988,0,.5,'sine',.25); tone(1319,.09,.6,'sine',.22); tone(1568,.18,.7,'sine',.18); } catch { /* no sound */ } };
  const buzz = () => { if (audio()) try { tone(150,0,.22,'sawtooth',.25); tone(90,.05,.3,'square',.2); } catch { /* no sound */ } };

  function drawBike(x, yy) {
    const hub = groundY() - yy - 8, bw = x, fw = x + 28;
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.arc(bw, hub, 8, 0, 7); ctx.moveTo(fw + 8, hub); ctx.arc(fw, hub, 8, 0, 7); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(bw, hub); ctx.lineTo(x + 7, hub - 15); ctx.lineTo(x + 20, hub - 15); ctx.lineTo(x + 11, hub);
    ctx.lineTo(x + 7, hub - 15); ctx.moveTo(x + 20, hub - 15); ctx.lineTo(fw, hub); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 3, hub - 15); ctx.lineTo(x + 10, hub - 15);
    ctx.moveTo(x + 20, hub - 17); ctx.lineTo(x + 25, hub - 15); ctx.stroke();
    ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(bw, hub, 2, 0, 7); ctx.arc(fw, hub, 2, 0, 7); ctx.fill();
  }
  function drawCone(x) {
    const g = groundY();
    ctx.fillStyle = RED; ctx.beginPath(); ctx.moveTo(x + 9, g - 24); ctx.lineTo(x + 17, g); ctx.lineTo(x + 1, g); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#FFF'; ctx.fillRect(x + 5, g - 14, 8, 3);
  }
  function fail() {
    if (failed) return;
    failed = true; obstacles = []; y = 0; vy = 0; onGround = true; buzz();
    const m = message();
    if (m) { m.className = 'pp-message pp-gag';
      m.replaceChildren(T('busted'), el('small', {}, T('busted_joke'))); }
  }
  function win() {
    const m = message();
    if (m) { m.className = 'pp-message pp-won'; m.replaceChildren(el('b', {}, T('won_title')), ` ${T('won_text', { month: monthName })}`); }
    bell();
    for (let i = 0; i < 90; i++) confetti.push({ x: W/2, y: H/2, vx:(Math.random()-.5)*320, vy:(Math.random()-.9)*340,
      c:[RED, INK, '#FFC400', '#FFF'][i%4], a:Math.random()*6, s:4+Math.random()*4 });
  }
  function hop() { if (started && !failed && onGround) { vy = -560; onGround = false; canvas.dataset.hops = String(++hops); } }
  function begin() {
    if (started || stopped || reduce || !alive()) return;
    started = true; road.style.display = 'none'; canvas.style.display = 'block';
    size(); shown = real(); y = 0; vy = -560; onGround = false; last = performance.now(); acc = 0;
    audio(); requestAnimationFrame(loop);
  }
  function loop(now) {
    if (!alive()) return;
    // Real time in small fixed steps, so a busy ERPx neither slows the game
    // down nor lets a cone skip through the bike. A long freeze counts as at
    // most a tenth of a second, so it never causes a crash you could not see.
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    ctx.clearRect(0, 0, W, H);
    const target = real();
    shown += (target - shown) * Math.min(1, dt * 6);
    const bikeX = slideX(shown);
    acc += dt;
    while (acc >= STEP) {
      acc -= STEP;
      if (!started || failed || stopped) continue;
      vy += 1800 * STEP; y -= vy * STEP; if (y <= 0) { y = 0; vy = 0; onGround = true; }
      const sp = 190 + shown * 90;
      spawn -= sp * STEP;
      if (spawn <= 0 && target < 0.95) { obstacles.push({ x: W + 10 }); spawn = 150 + Math.random() * 190; }
      for (const o of obstacles) o.x -= sp * STEP;
      obstacles = obstacles.filter(o => o.x > -20);
      const bx = bikeX + 4;
      for (const o of obstacles) { if (bx < o.x + 16 && bx + 32 > o.x + 2 && y < 24) fail(); }
    }
    ctx.strokeStyle = TRACK; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, groundY() + 1); ctx.lineTo(W - 22, groundY() + 1); ctx.stroke();
    ctx.strokeStyle = RED; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(0, groundY() + 2); ctx.lineTo((W - 22) * shown, groundY() + 2); ctx.stroke();
    ctx.strokeStyle = RED; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(W - 11, groundY() - 3, 9, 0.15, Math.PI - 0.15); ctx.stroke();
    for (const o of obstacles) drawCone(o.x);
    drawBike(bikeX, y);
    if (confetti.length) {
      for (const p of confetti) { p.vy += 520 * dt; p.x += p.vx*dt; p.y += p.vy*dt; p.a += dt*6;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c; ctx.fillRect(-p.s/2,-p.s/2,p.s,p.s); ctx.restore(); }
      confetti = confetti.filter(p => p.y < H + 20);
    }
    requestAnimationFrame(loop);
  }
  // While the fill runs, Space belongs to the game: ERPx keeps moving the
  // focus into its own fields, and a space typed there would only do harm.
  const onKey = e => {
    if (e.code !== 'Space' || !alive() || stopped || reduce) return;
    e.preventDefault();
    e.stopPropagation();
    started ? hop() : begin();
  };
  const swallow = e => { if (e.code === 'Space' && alive() && !stopped && !reduce) { e.preventDefault(); e.stopPropagation(); } };
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keypress', swallow, true);
  window.addEventListener('keyup', swallow, true);
  road.addEventListener('pointerdown', e => { e.preventDefault(); begin(); });
  canvas.addEventListener('pointerdown', e => { e.preventDefault(); hop(); });
  window.addEventListener('resize', () => { if (started) size(); });
  return {
    conclude(success) {
      stopped = true;
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keypress', swallow, true);
      window.removeEventListener('keyup', swallow, true);
      if (success && started && !failed) win();
    },
  };
}

function el(tag, attrs = {}, text) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
}

function makeDraggable(panel, handle) {
  let dx = 0;
  let dy = 0;
  let dragging = false;
  const move = e => {
    if (!dragging || !panel.isConnected) return;
    panel.style.left = `${e.clientX - dx}px`;
    panel.style.top = `${e.clientY - dy}px`;
    panel.style.right = 'auto';
    panel.style.margin = '0';
  };
  const up = () => {
    dragging = false;
    if (!panel.isConnected) {
      document.removeEventListener('mousemove', move);
      document.removeEventListener('mouseup', up);
    }
  };
  handle.addEventListener('mousedown', e => {
    if (e.target.closest('button')) return;
    dragging = true;
    dx = e.clientX - panel.offsetLeft;
    dy = e.clientY - panel.offsetTop;
  });
  document.addEventListener('mousemove', move);
  document.addEventListener('mouseup', up);
}

// Shows the popup with a first message; returns its body.
function openPanel() {
  const style = el('style', { id: STYLE_ID });
  style.textContent = STYLE;
  document.head.append(style);
  if (!document.querySelector('link[href*="family=Poppins"]')) {
    // no-referrer: Google must not learn the ERPx address from this request.
    document.head.append(el('link', { rel: 'stylesheet', referrerpolicy: 'no-referrer', href: 'https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&family=Barlow+Condensed:wght@400;500&display=swap' }));
  }
  const panel = el('div', { id: PANEL_ID, role: 'dialog', 'aria-label': 'Pedal Pay' });
  const bar = el('div', { class: 'pp-bar' });
  const name = el('span', {}, 'Pedal Pay');
  name.append(el('i', {}, '.'));
  const close = el('button', { class: 'pp-x', type: 'button', 'aria-label': T('close') }, '✕');
  close.addEventListener('click', closePanel);
  bar.append(name, close);
  const body = el('div', { class: 'pp-body' });
  body.append(el('p', { class: 'pp-message', id: 'pedal-pay-message', role: 'status' }, T('p_getting')));
  panel.append(bar, body);
  document.body.append(panel);
  makeDraggable(panel, bar);
  return body;
}

function say(body, text) {
  body.replaceChildren(el('p', { class: 'pp-message', id: 'pedal-pay-message', role: 'status' }, text));
}

const kmText = n => (Math.round(n * 100) / 100).toLocaleString('nl-BE');
const monthKey = c => `${c.year}-${String(c.month0 + 1).padStart(2, '0')}`;

// First: which month? Up to three months with rides, the suggested one picked.
function run(body, data) {
  if (data.refused) return say(body, T(WHY_NOT[data.refused]));
  if (!data.kmPerRide) return say(body, T('set_km_first'));
  let bikeDays;
  try {
    bikeDays = ERPx.existingDates();
  } catch {
    return say(body, T('open_claim_first'));
  }
  const todayKey = window.__pedalPayToday || data.today || toKey(new Date());
  const choices = monthChoices(data.rides, todayKey);
  if (!choices.length) return say(body, T('no_rides_yet'));

  let picked = choices.findIndex(c => c.picked);
  body.replaceChildren(el('p', { class: 'pp-message', id: 'pedal-pay-message' }, T('which_month')));
  const group = el('div', { role: 'radiogroup', 'aria-labelledby': 'pedal-pay-message' });
  const go = el('button', { class: 'pp-go', id: 'pedal-pay-go', type: 'button' });
  const options = choices.map((c, i) => {
    const opt = el('button', { class: 'pp-opt', type: 'button', role: 'radio', 'data-month': monthKey(c) });
    opt.append(el('span', { class: 'pp-radio' }), el('b', {}, monthYearOf(new Date(c.year, c.month0, 1))), document.createTextNode(' '),
      el('small', {}, `${T('rides', { n: c.rides })} · ${kmText(c.rides * data.kmPerRide)} km`));
    opt.addEventListener('click', () => { picked = i; mark(); });
    opt.addEventListener('keydown', e => {
      const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      picked = (picked + step + choices.length) % choices.length;
      mark();
      options[picked].focus();
    });
    return opt;
  });
  function mark() {
    options.forEach((o, i) => {
      o.setAttribute('aria-checked', String(i === picked));
      o.tabIndex = i === picked ? 0 : -1;
    });
    go.textContent = T('add_month', { month: monthNameOf(new Date(choices[picked].year, choices[picked].month0, 1)) });
  }
  group.append(...options);
  mark();
  go.addEventListener('click', () => fill(body, data, bikeDays, choices[picked]));
  body.append(group, go, el('p', { class: 'pp-fine' }, T('fine_print')));
  go.focus();
}

// Then: make ERPx match the app for that month, a bike riding to the smile.
async function fill(body, data, bikeDays, { year, month0 }) {
  const monthName = monthNameOf(new Date(year, month0, 1));
  const plan = planMonth(data.rides, bikeDays, year, month0);
  const total = plan.add.length + plan.remove.length;
  if (total === 0) {
    const upToDate = T('up_to_date', { month: monthName });
    say(body, upToDate.charAt(0).toUpperCase() + upToDate.slice(1));
    body.append(el('p', { class: 'pp-status', id: 'pedal-pay-status' }, upToDate.charAt(0).toUpperCase() + upToDate.slice(1)));
    setTimeout(closePanel, 4000);
    return;
  }

  const parts = [];
  if (plan.add.length) parts.push(T('adding', { n: plan.add.length, month: monthName }));
  if (plan.remove.length) parts.push(plan.add.length ? T('also_removing', { n: plan.remove.length }) : T('removing', { n: plan.remove.length, month: monthName }));
  say(body, parts.join(' · '));
  const road = el('div', { class: 'pp-road', id: 'pedal-pay-progress', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(total), 'aria-valuenow': '0', 'aria-label': T('progress') });
  const fillBar = el('div', { class: 'pp-fill' });
  const bike = el('div', { class: 'pp-bike', 'aria-hidden': 'true' });
  bike.innerHTML = RIDER;
  road.append(el('div', { class: 'pp-line' }), fillBar, el('div', { class: 'pp-finish', title: T('finish') }), bike);
  const totalKm = plan.add.length * data.kmPerRide;
  const row = el('div', { class: 'pp-row' });
  const count = el('b', {}, '0');
  const counts = el('span', { id: 'pedal-pay-count' });
  const kmLine = el('span', { id: 'pedal-pay-km' }, T('km_of', { done: 0, total: kmText(totalKm) }));
  counts.append(count, document.createTextNode(T('of_days', { n: total })));
  if (plan.add.length) counts.append(document.createTextNode(' · '), kmLine);
  const stop = el('button', { class: 'pp-stop', id: 'pedal-pay-stop', type: 'button' }, T('stop'));
  row.append(counts, stop);
  const status = el('p', { class: 'pp-status', id: 'pedal-pay-status', role: 'status' });
  body.append(road, row, status);

  let game = null;
  try { game = attachGame({ road, totalDays: total, getDone: () => done, monthName }); } catch { game = null; }

  let stopping = false;
  stop.addEventListener('click', () => { stopping = true; stop.disabled = true; stop.textContent = T('stopping'); });
  let done = 0;
  let added = 0;
  let removed = 0;
  const step = () => {
    done++;
    const share = done / total;
    fillBar.style.width = `calc((100% - 22px) * ${share})`;
    bike.style.left = `calc((100% - 22px) * ${share})`;
    road.setAttribute('aria-valuenow', String(done));
    count.textContent = String(done);
    kmLine.textContent = T('km_of', { done: kmText(added * data.kmPerRide), total: kmText(totalKm) });
  };
  const tally = () => [added ? T('added', { n: added }) : '', removed ? T('removed', { n: removed }) : ''].filter(Boolean).join(', ') || T('nothing_changed');
  const finish = text => { stop.remove(); status.textContent = text; };

  try { ERPx.setTravelPurpose(travelPurpose(year, month0)); } catch { /* optional field */ }
  const work = [...plan.remove.map(key => ['remove', key]), ...plan.add.map(key => ['add', key])];
  for (const [kind, key] of work) {
    if (stopping) { try { game?.conclude(false); } catch { /* cosmetic */ } return finish(T('stopped', { tally: tally() })); }
    try {
      if (kind === 'remove') { await removeBikeLine(key); removed++; }
      else { await createBikeExpense(expenseGrid(), key, data.kmPerRide); added++; }
    } catch (err) {
      try { game?.conclude(false); } catch { /* cosmetic */ }
      return finish(T('stopped_at', { key, err: err?.message || err, tally: tally() }));
    }
    step();
  }
  const told = tally();
  finish(T('done', { tally: told.charAt(0).toUpperCase() + told.slice(1) }));
  try { game?.conclude(true); } catch { /* cosmetic */ }
  setTimeout(closePanel, 5000);
}

// ERPx is an ExtJS app, so Ext with its component query is the sign we are on
// it. On any other site the bookmark warns and changes nothing — it never
// opens the small window or asks to share rides.
function looksLikeERPx() {
  try { return typeof Ext !== 'undefined' && Boolean(Ext) && typeof Ext.ComponentQuery?.query === 'function'; }
  catch { return false; }
}

if (document.getElementById(PANEL_ID)) {
  closePanel();
} else {
  const body = openPanel();
  if (!looksLikeERPx()) {
    say(body, T('wrong_page'));
  } else {
    requestRides().then(data => {
      if (document.getElementById(PANEL_ID)) run(body, data);
    });
  }
}
