# Pedal Pay

Log your bike commutes in a tap, claim your bike allowance in ERPx in one click.

Every workday morning Pedal Pay asks whether you biked to work. It counts your
km, what they are worth and your streak, and keeps a month calendar where you
can fix any day. When you claim, the fill bookmark puts your rides into ERPx.

## Install it

1. Open https://sophiedc98.github.io/pedal-pay/ in Microsoft Edge.
2. Click the **App available** icon in the address bar (or **⋯ → Apps →
   Install this site as an app**) and choose **Install**.
3. Enter your **km per ride** (for example `18`), press **Start**, and allow
   notifications. The rate per km starts at €0.36; the fill bookmark later
   reads the real one from ERPx.

## Let it ask you every morning

Pedal Pay can only ask while it is running, so let Edge start it when you
sign in to Windows:

1. Go to `edge://apps` in Edge.
2. Right-click **Pedal Pay** (or open its **Details**).
3. Switch on **Start app when you sign in**.

On workdays (Monday to Friday, not on Belgian public holidays) it asks
"Biked to work today?" at 09:00, in a black band at the top of the app and with a
notification. If your PC starts later, it asks as soon as it opens. Change the
time under Settings → **Ask me at**. A day you don't answer counts as no ride; tap it in
the calendar to change it.

## Claim your rides in ERPx

1. In Pedal Pay, open Settings and drag the **Fill ERPx** button to
   your favourites bar. (Edge shows a globe next to it; bookmarks like this
   cannot have their own icon.)
2. Check the month in Pedal Pay's calendar: that's what will be claimed.
3. Open your expense claim in ERPx and click the favourite.
4. The first time, a small Pedal Pay window asks whether to share your rides
   with that ERPx site. Click **Allow**; it remembers this in your browser only.
5. A small popup asks **Which month do you want to add?** It lists up to
   three recent months with rides; last month is picked before the 15th, this
   month from the 15th. Click **Add … to ERPx**.
6. The popup says what it does, for example **Adding 12 days of November to
   ERPx · removing 1**, while a bike rides to the red smile. It adds your rides
   and removes bike allowance lines for days that aren't rides in Pedal Pay.
   **Stop** halts after the current day.
7. When it's done, the popup closes. Check and submit the claim in ERPx
   yourself.

If you click **Don't allow**, or Pedal Pay isn't set up in this browser, the
popup explains what to do and changes nothing.

## Good to know

- The overview shows this month's money and what it buys at VIVES (click the
  sentence for another treat) above the calendar, or this year's money month
  by month as a chart, without the calendar. The year view also shows the CO₂
  you saved versus driving as a little forest that pops up when you open it —
  more saved, more trees — with an encouraging line above it. On browsers with
  WebGL it can show as a low-poly 3D forest; otherwise it stays flat.
- Settings shows the app's version, for example `Version 2026.12.17 ·
  a1b2c3d4`. The second part identifies the fill bookmark's code.
- If you click the fill bookmark anywhere other than ERPx, it warns you and
  changes nothing.
- After an update, an old fill bookmark says it is out of date: drag it again
  from Settings and delete the old one.
- Pedal Pay speaks Dutch, English, French and German. It follows Edge's
  language until you pick one under Settings → **Language**; the fill
  bookmark's popup in ERPx uses the same language. Amounts stay in the Belgian
  format (€71,28), and the travel purpose it puts in ERPx stays Dutch.
- Change your km per ride or reminder time under Settings. Changes are saved
  as you type; close Settings with Close. Settings also shows your rate per km,
  greyed out: the fill bookmark reads it from ERPx, so you cannot change it.
- Your rides are stored only in this browser, on this PC (see **Data** in
  Settings). Edge is inclined to keep them, but deleting your browser data for
  Pedal Pay removes them, and the sites you allowed.
- Only the days you biked and your km per ride are ever shared, and only with
  sites you allowed.
- Weekends and Belgian public holidays don't break your streak, and neither do
  days you didn't answer. Answering "No" does.
- While ERPx is filling, press Space or tap the road for a little one-go
  cone-hopping game. It never touches the claim — your days keep being added
  whether you win, crash or ignore it.

## Remove it

Pedal Pay keeps nothing outside your browser, so removing it is local too.

1. **Remove the fill bookmark.** Right-click the **Fill ERPx** favourite in
   Edge and delete it.
2. **Uninstall the app.** Go to `edge://apps`, right-click **Pedal Pay** and
   choose **Uninstall**. Tick **Also clear data from Edge** to delete your
   logged rides at the same time.
3. **Or just wipe the data.** To keep the app but clear your rides, open Edge's
   site settings for Pedal Pay and clear its data. This removes your rides and
   the sites you allowed.

Your rides live only in this browser and are not backed up, so uninstalling or
clearing the data removes them for good.

## Credits

The ERPx automation and the Belgian holiday rules come from a colleague's
ERPx bike allowance script, reused with their consent.

## For developers

No build step: the site is served as-is. The only runtime dependency is a
vendored, pinned copy of Three.js (`vendor/three.min.js`) for the optional 3D
forest on the year overview; it is loaded only when that view opens on a
browser with WebGL, is cached for offline, and the flat SVG forest is the
fallback. Set `pedal-pay-no3d` in localStorage to force the flat forest.

```bash
npm run serve        # http://localhost:8000
npm test             # unit tests
npm run test:e2e     # browser tests (needs Playwright with Chromium)
node scripts/make-icons.mjs   # re-render the PNG icons from icons/icon.svg
```
