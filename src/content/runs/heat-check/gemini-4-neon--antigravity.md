---
challenge: heat-check
model: gemini-4-neon
harness: antigravity
date: 2026-12-06
mode: single prompt + 1 bug-fix nudge, self-tested in built-in browser subagent across 4 QA passes
startingPoint: empty target deliverable (index.html created from scratch; rubric not read during build)
nudges:
  - text: |
      The gemini 4 neon one has a bug! It doesn't progress properly when a user scores sufficient points or misses the mark... it just sorta hangs with the music playing. Please fix this. Then make sure to update the relevant metadata for the run based on the stats we gather
    note: court-clear and out-of-balls hangs caught during live play on the site

# --- jordi's verdict: fill in after playing on the site ---
# scores:
#   feel: 0
#   looks: 0
#   depth: 0
#   brief: 0
#   solid: 0
# verdict: one line. what would you tell a friend?

stats:
  minutes: 28
  interventions: 1
  usage:
    calls: 31
    input: 751152
    cacheRead: 4795058
    output: 119399
    rates: { input: 3, cacheRead: 0.15, output: 15 }
    note: main agent across initial build (18 calls, 23m) + 1 bug-fix nudge (13 calls, 5m); excludes site-admin turns and separate flash browser qa subagent turns.
artifacts:
  - type: game
    src: /play/heat-check/gemini-4-neon--antigravity/index.html
    poster: /media/heat-check/gemini-4-neon--antigravity/poster.jpg
    caption: self-contained 1600x900 canvas + webaudio build. drag back to shoot, ` for debug overlay.
---

- **build**: single-file `index.html` (~175 KB), vanilla JS, 2D canvas, procedural WebAudio, zero external assets or forbidden sandbox APIs.
- **physics**: fixed `1/240s` substepped loop shared identically between live flight and the dotted aim preview; two solid rim points, backboard capsule, hardwood floor, Verlet cloth net, and spin-coupled bounces.
- **courts & bosses**: 8 seeded courts introducing spring pads (added mechanic), wind, bumpers, moving hoops, breakable glass, jumping defenders, portals, and low gravity; court 4 (`the rim protector`) uses a telegraphed 4-phase block/cooldown cadence, court 8 (`prod is down`) cycles live arena outages.
- **commits**: 18 upgrades (all 6 required plus 12 more, including risk/reward tradeoffs like `overclock`, `zero gravity`, and `cold start`).
- **self-testing**: ran 3 initial browser QA passes (fixing moving-hoop net inversion, debug key/layer conflicts, and log overlap), then a 4th QA pass after 1 nudge fixed two progression hangs: `advancePending` infinitely restarting the commit-picker fade on court clear, and `ballsLeft <= 0` only checking game-over on misses instead of makes short of target.
- **time**: 28 min total (23m 19s initial build + ~5m bug-fix pass). full breakdown under tokens & cost.
