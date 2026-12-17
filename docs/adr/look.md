# Look

Pedal Pay is a tool for VIVES colleagues, so it follows the VIVES house style
(Huisstijlgids, 2024): VIVES red #E00020, black #1E1E1E, a lot of white and a
little sand #EFEEE9. Greys are tints of black only (#CCCCCC, #999999, #666666,
#333333). Type is Poppins throughout, Lora italic for the one highlighted line
(the VIVES treat), and Barlow Condensed only for small captions. Text is
left-aligned; buttons are square; there are no emoji as icons, no shadows, no
gradients and no pills. The VIVES smile appears sparingly: before the streak,
and as the finish of the progress road in ERPx. The earlier brick-orange and
yellow look was dropped for this.

Readability comes before decoration. All text reaches at least 4.5:1:
secondary text is 60 % black (5.7:1 on white). Red is text only on white
(5.0:1); on VIVES black it would reach only 3.3:1, so dark mode uses red as a
fill behind white text or as a line. A red stripe behind text, as the guide
offers, was tried and dropped because it read as struck-through text. Colour
is never the only signal: a ride is a red fill with a bold white number, a
day an outline, a holiday a sand fill, today a thick ring, and a legend names
all four. Every control shows a 3 px focus outline and is at least 42 px high
(calendar days 36 px).

The official VIVES logo appears only unchanged, bottom right in Settings, on
white as the guide asks, and as its negative version in dark mode. The guide
forbids own logo variants, so the app icon is ours: a VIVES-red square with a
white bike. The fill popup in ERPx and the small Pedal Pay window use the same
look.

The overview leads with the money. This month shows it with a VIVES treat in
Lora: what the money buys, from a short list of VIVES prices and in one of a
few playful wordings ("14 sandwiches. The car is jealous."), changing when
the overview opens, when the month is shown again and on a click, never by
itself. This year shows the year's total and twelve columns: this month red,
the other months grey as context (checked for colour-blind readers), with
amounts on hover and focus and a hidden table for screen readers; the
calendar is hidden there, so the year view is the chart alone. Under it a line
names the CO2 kept out of the air versus driving and the trees that stands for,
with a headline that grows with it; one young tree takes in about 22 kg a year,
so the tree count is honest. A small forest then grows below the line: red and
ink trees of a few kinds (oak, birch, bushy fir) and mixed sizes, paler and
smaller toward the back for depth, that pop up one by one when the year view
opens and sit still under reduced motion. The trees are cosmetic; the line
carries the same numbers for screen readers.

That forest can also render as optional low-poly 3D — red trees, grey boulders
and small bushes, pebbles, grass and flowers, flat-shaded with one light and
soft shadows. This is the one deliberate exception to the flat, shadowless rule
above, kept to that single decorative corner. It is a progressive enhancement:
it replaces the flat forest only where WebGL is present, is drawn with a
vendored, pinned Three.js (the app's one dependency, cached for offline so the
site stays self-hosted and offline-ready), and falls back to the flat SVG
forest everywhere else — which also remains the screen-reader description. The
flat forest, not the 3D one, is the baseline. `pedal-pay-no3d` in storage forces
the flat forest.

The showcase this came from: pedal-pay-vives-showcase.html (round 3, shared
with Sophie).
