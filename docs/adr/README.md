# Decisions

One file per topic, named by the topic, such as `storage.md`. When a choice on
a topic changes or grows, rewrite that topic's file so it states the current
decision. Write a new file only for a new topic. Never number a file, whatever
another skill's format says. Git keeps the history.

A decision belongs here when it is hard to reverse, would surprise someone
reading the code, and came from a real trade-off. Anything else lives in the
code and its tests.

A file holds a title, then in a few sentences the context, the decision and
why. Add the rejected options only when the reason they lost is worth
remembering, and the consequences only when they are not obvious.

The list below groups the topics by area, one line each. It is the map: read
it to find which decisions bear on a piece of work.

## Data

- [Storage](storage.md) rides live in the browser on the work PC, no server.

## App

- [Morning prompt](morning-prompt.md) a strip over the main screen at the reminder time, plus a notification.
- [Hosting](hosting.md) static site on GitHub Pages, in Dutch, English, French and German.
- [Look](look.md) yellow bike on brick orange, night navy in dark mode, round days.

## ERPx

- [ERPx fill](erpx-fill.md) the fill bookmark fetches rides through a small window and makes one month in ERPx match them.
