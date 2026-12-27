# Working on Name the World

A map-naming game in one file, `index.html`, with `sw.js` (offline cache), the
fine outlines `geo-hi.json` and `us-hi.json`, a leaderboard worker in `server/`,
and the build scripts that make the data in `tools/`.

## Before changing anything

Read `docs/LESSONS.md` - the section for what you are about to touch. It holds
what has gone wrong before and the rule that came out of it: performance,
map data, phone quirks, process. When something breaks for a reason that
could break something else, add it there.

## How changes go out

- Work on the session's development branch and push each commit there and to
  the preview branch; the preview deploys to Cloudflare Pages.
- Every change bumps the build string in `index.html` (`build <date> · vNNN`)
  and `VERSION` in `sw.js`, or phones keep the old copy.
- `main` is production. Push to it only when the owner says "Deploy" or "Push
  it live": run the whole suite first (`node test/run.mjs`, about six minutes),
  check `origin/main` is an ancestor of the commit, then push the commit to
  `main`.
- Run the tests that touch a change, not the whole suite, on each commit; the
  whole suite before a deploy.

## Checks for kinds of change

- **Anything that runs every frame** (drawing, label layout, anything called
  from `applyView` or `turn`): run `tools/perf/world-frames.mjs` or
  `tools/perf/board-raster.mjs` before and after, against the last build.
- **New or rebuilt outlines**: check coverage against the coarse map (gaps,
  holes), and the drawing cost as above. The build commands are at the top of
  each script in `tools/`.
- **A bug found on a phone**: add a test for it in `test/`, with a line in
  `test/README.md` saying why it exists.
- **Deleting code**: search for every caller of what goes.

## Style

Comments explain why, in plain sentences, and name the bug they answer. No
model identifiers in commits, code or files.
