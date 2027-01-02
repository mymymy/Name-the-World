# Lessons

What this project has learned the hard way, kept so it is not learned again.
Each entry is a rule, the reason for it, and where it bit. Read the section
that touches what you are about to change before changing it; add to it when
something breaks for a reason that could break something else.

## Performance

**Measure before and after, against the previous build.** `tools/perf/` has the
scripts: `world-frames.mjs` (script time per frame on the globe) and
`board-raster.mjs` (drawing time on a board). Run them on the change and on an
older checkout (`ROOT=...`) and compare. Headless Chrome draws in software, so
compare builds, not against 16ms. Measure with the fine outlines loaded - over
http, not `file://`, where they are skipped.

Numbers to expect, phone viewport, as of v295 - a change that moves these much
needs a reason:

| | |
|---|---|
| globe, nothing named, drag / pinch | 6-12 ms script a frame |
| globe, every country named | 20-40 ms (the label layout; the one known heavy case) |
| states, 60 frames of drag+pinch | RasterTask about 370 ms at the opening zoom, about 235 ms zoomed in (v295) |

**Never read layout in per-frame code.** `getBoundingClientRect`, `getScreenCTM`,
`innerWidth`, `innerHeight` and the visual viewport all make the browser lay
the page out first when anything has changed. Use `wrapRect()`, `svgCTM()`,
`viewDims()`, which are cached and dropped on resize, scroll and the
ResizeObserver. Bitten three times: the states zoom (fitZoom read per label,
v262), the globe (placeZoom, viewWindow and kbTop read every frame, v268), and
the label layout key reading `innerWidth`.

**Do each piece of work once a frame.** `applyView()` and `turn()` both laid the
names out, so a drag did it twice, the first time at the turn the map had just
left (v268). Pass `applyView(true)` when a `turn()` follows. Calling the label
placement twice a frame also breaks its hysteresis - that is what made the
world's leader lines flicker.

**Cache by what does not change.** The shore grid was rebuilt from 100k points on
every frame of a drag because it was keyed by board position, which moves as
the globe turns; keyed by longitude it never needs rebuilding (v268).

**Fine geometry costs drawing, in proportion to its points, everywhere it is
drawn.** Each time finer outlines went in, the map got slower: geo-hi.json on
the globe (4x the points at 4x zoom), us-hi.json on the states (3x the drawing).
What fixed it, and what any new geometry needs from the start:
- leave out what is off the screen (`ringPath` drops runs of coast past the
  view, v268);
- use a coarse copy when zoomed out and the fine one only past a zoom where it
  shows (`HI_AT` on the globe, `usDetail()` on the states, v293);
- cut big outlines into pieces, each its own path, so the parts off the screen
  cost nothing - one path for all of Canada was worked through for every tile
  of the screen (v293). Cut pieces are filled without a stroke and the coast
  drawn over them as lines, with the squares overlapping a hair, or the cuts
  show;
- write the numbers small (`tools/path-compact.mjs`: relative steps, halving the
  file, v294).

**Animate effects on their own layer, not inside the map.** A CSS animation on a
shape in the map's SVG (the flash, the swell, the rings round an answer) has
the map redrawn on every frame of it. On coarse outlines nobody noticed; on the
states' fine ones the celebration ran in slow motion on a phone (v295). Effects
go on `#fx`, a separate layer over the map that follows its transform.

**Animate by time, not by frame.** The confetti moved a fixed step a frame, so a
phone that fell behind played it in slow motion (v295). Anything animated in
script takes the time since the last frame.

**Headless Chrome is not an iPhone.** WebKit is not available here, and Chrome
measured the celebration as no worse with the fine outlines while the phone
plainly lagged. Treat a phone report as real even when the scripts disagree,
and look for what WebKit is known to do worse: redrawing whole SVGs, and
`vector-effect: non-scaling-stroke` on long paths, which it recomputes on every
draw.

**A copy of a shape goes stale when the shape changes.** The selected state's
outline is a copy of its path drawn on top; when the states switched to their
fine outlines on zooming in, the copy kept the coarse one, and New York's blue
line cut straight across Long Island Sound (v296). Anything that swaps
geometry calls `syncSelRing()`.

**A cache that only events can clear needs a net under it.** The map's box
and its drawing's place on the screen are kept between frames and dropped on
resize, scroll and the like, and the off-screen trimming trusts them. On a
first load on an iPhone something moved without any of those events, the
cache stayed wrong, and the map was drawn as spikes with Spain and Africa
missing until a refresh (v298). `recheckView` reads them afresh once a second
and on load, fonts, tab return and touch, and redraws only if they had gone
stale. Anything that trusts a kept measurement should have such a check.

## Map data

**A new data source has new holes.** Natural Earth keeps apart places the game
counts in with a country, and each one showed as a gap or a fake lake once the
fine outlines were drawn: Baikonur (in Kazakhstan), Somaliland, Northern Cyprus,
Siachen, Hong Kong, Macao, Aland. `tools/build-geo-hi.mjs` folds them in
(`FOLD`). After any change to the outlines, check for land the coarse map gives
a country that the fine map leaves empty, and for holes the coarse map does not
have - the scripts that found these compared coverage on a grid.

**Two outlines of one border never match.** The states' coarse borders and Natural
Earth's Canada and Mexico drifted apart by a kilometre or two along rivers. The
cure is one source for both sides (the states are now cut from the fine US
outline, v292), not a strip underneath to hide the gap.

**Disputed places.** The map draws who holds a place, except an annexation almost
nobody recognises (Crimea is drawn as Ukraine's). A note goes on the place where
the disputed land is drawn: the territory itself where it is its own question
(Western Sahara, Taiwan, Kosovo), the country containing it otherwise - never
on the claimant as well.

**polygon-clipping trips on near-coincident edges.** Work piece by piece, round to
a grid (hundredths of a unit), and retry a failed operation on the snapped
input rather than one giant operation over everything.

## Phones

**The keyboard resizes the page.** Chrome on an iPhone shrinks the page for it, so
every answer given is followed by a resize as it goes. Anything on `resize`
must not treat a height-only change as a new screen: refitting a board then
threw the map off the place just answered (Alaska, v294).

**It scrolls the page as well, and a fix for one game is a fix for all of them.**
Chrome on an iPhone also scrolls the page up by its toolbar's height when the
keyboard comes, however the page is pinned. The flags game was fitted to the
visual viewport (`fitBody`) and coped; the map games were left out and showed
the same bug months later, header off the top (v296). When a phone quirk is
fixed in one game, ask which other games meet the same quirk, and fix them
together. `test/kbpush.mjs` fakes the visual viewport to check it.

**Old guesses about the keyboard outlive the keyboard.** Before any page had
been seen to shrink, room was held back for it from guesses: 64px for iOS's
form bar, and a remembered inset "while the keyboard is on its way". Once the
page is fitted to what can be seen, both are wrong, and each kept the box a
hand's width up the map (v297). Ask `keyboardUp()` first; guess only when it
cannot say.

**iOS ignores `user-scalable=no`.** Stopping the page itself zooming needs
`touch-action` on the root and `gesturestart` refused (v270).

**WebKit leaves stale pixels where the map has moved off.** Zooming the states
out left the plate's bottom edge, frame and a strip of sea behind at every
step, stacked down the screen (v296). `#repaint`, an invisible sheet over the
whole map nudged in `applyView`, makes it repaint everything; it costs nothing
measurable, since a map that moves as a whole is repainted anyway. Unverified
here (no WebKit) - if the smear comes back, this is where to look.

**WebKit is not Chromium.** `em` in SVG `tspan` offsets and stale layout after
changing them differ; rebuild tspans with absolute positions. Nothing here runs
WebKit, so anything WebKit-specific needs checking on a phone.

## Process

**The flag lines have a voice, and it is the owner's.** Worked out in review:
a small story or consequence beats a stock meaning (Monaco complained, and
Indonesia kept it; Romania said it was keeping its flag); say what is in an
emblem and why, since that is what the player is looking at; full sentences,
never telegraphese ("Thought to be the oldest", not "Thought the oldest");
up to about four lines on the card when the story needs it. Quips are
allowed, rarely, and in the owner's register - two or three plain words after
the facts ("So there.") - never a clever aside, and never on war, guns or
anything people died for. Generic wit was turned down every time.

**Facts written from memory get checked against a source before they ship.**
The 199 flag lines were written from memory; checked against each flag's
Wikipedia article, 46 were wrong or unsupported - wrong dates (Cambodia's
Angkor Wat since 1875, not 1850), wrong meanings (Trinidad's black is the
earth, Togo's star is peace), stories the article does not tell (Turkey's
pool of blood, Kuwait's poem). The articles are fetched one at a time,
seconds apart: faster, and Wikipedia refuses with 429 for a while.

**A function can vanish with the code around it.** The zoom keys called a function
deleted in September and did nothing for three months; no test pressed them.
When deleting code, search for every caller of what goes. A bug found on a phone
gets a test (`test/zoomkeys.mjs` is the one for that and the Alaska jump).

**Write down the why next to the code.** The comments in index.html say why
things are as they are, and which bug each one answers. Keep doing it, and keep
this file for what cuts across the code.
