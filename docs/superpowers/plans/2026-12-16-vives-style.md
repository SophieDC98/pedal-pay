# VIVES Style Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Restyle Pedal Pay to the VIVES house style, show the money as the overview's hero (VIVES treats this month, the bike year this year), and let the fill bookmark ask which month to add.

**Architecture:** As before: a static site with no build step and small, testable modules. New pure modules: `src/treats.js` (the price list and the message) and the month helpers in `src/stats.js` and `src/fill-logic.js`. `index.html`, `handoff.html`, `styles.css` and `fill/panel.js` get the new look.

**Spec:** the showcase approved by Sophie (`pedal-pay-vives-showcase.html`, round 3), `docs/adr/look.md`, `docs/adr/erpx-fill.md`.

## Global Constraints

- **Colours:**
  - VIVES red `#E00020`, black `#1E1E1E`, white, sand `#EFEEE9`.
  - Greys are tints of black: `#CCCCCC`, `#999999`, `#666666`, `#333333`.
  - Secondary text is `#666666`.
  - Red is text only on white. In dark mode red is a fill or a line.
- **Fonts:** Poppins for everything (Arial fallback), Lora italic for the treat line, Barlow Condensed for small captions of 14 px or more.
- **Shapes:** square buttons at least 42 px high, no emoji, no shadows, no gradients, a visible 3 px focus outline.
- **Money:** Belgian notation, `€71,28`. Interface text stays English.
- **The VIVES logo:** unchanged, bottom right in Settings; the negative version in dark mode. The app icon is a red square with a white bike, not a logo variant.
- **The treat:** changes on opening the overview, on switching to This month, and on a click; never by itself.

## Tasks

1. **Treats and month money.**
   - `src/treats.js`: `TREATS` (seven items with prices) and `treatMessage(money, treat) -> { count, text }`.
   - `src/stats.js`: `monthlyTotals(state, year) -> [{ rides, km, euros }] × 12`.
   - `formatEuros` switches to the Belgian format.
   - Unit tests for all three.
2. **Month choice logic.** `src/fill-logic.js`: `monthChoices(rides, todayKey) -> [{ year, month0, rides }]`, at most 3, newest first, with `defaultMonth` preselected when it is in the list. Unit tests.
3. **The app restyled.**
   - `styles.css` rewritten.
   - `index.html`:
     - wordmark, the Settings/Close words, the month view (money, treat, streak with smile) and the year view (total and twelve columns)
     - the calendar legend
     - the morning question as a black band
     - Settings with the logo (`icons/vives-logo.svg` and `icons/vives-logo-negative.svg`)
   - `src/app.js` renders it all.
   - The icon is redrawn and the PNGs re-rendered; the manifest gets the new colours.
   - The browser tests are updated for the new texts and new ones added (treat click, year columns, logo).
4. **The small window restyled.** `handoff.html` uses the new styles.
5. **The ERPx popup.**
   - `fill/panel.js`: the month choice first, then the progress road ending in the smile, in the VIVES look, light and dark.
   - The browser tests choose a month before filling.
6. **Docs and version.** Update `docs/adr/look.md`, `docs/adr/erpx-fill.md`, `CONTEXT.md`, the README and `VERSION`.
