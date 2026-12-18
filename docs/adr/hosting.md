# Hosting

The app is a static site published with GitHub Pages from a public
repository, so colleagues install it from a plain URL with nothing to run. Its
interface speaks Dutch, English, French and German: it follows Edge's language
unless one is picked in Settings. Money stays in the Belgian format and the
data put into ERPx stays Dutch.

There is no build step: the files in the repository are the site. A `.nojekyll`
file turns GitHub's Jekyll off, so every file is published verbatim, including
the `vendor/` folder (the pinned Three.js for the optional 3D forest) that
Jekyll would otherwise skip. A service worker serves the files network first
and falls back to its cache when offline, so colleagues get a new version on
their next start rather than a stale copy.
