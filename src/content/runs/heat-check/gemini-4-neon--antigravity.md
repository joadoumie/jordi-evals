---
challenge: heat-check
model: gemini-4-neon
harness: antigravity
date: 2026-12-06
mode: single prompt, self-tested in built-in browser subagent across 3 QA passes
startingPoint: empty target deliverable (index.html created from scratch; rubric not read during build)
nudges: []

# --- jordi's verdict: fill in after playing on the site ---
# scores:
#   feel: 0
#   looks: 0
#   depth: 0
#   brief: 0
#   solid: 0
# verdict: one line. what would you tell a friend?

stats:
  minutes: 23
  outputTokens: 106944
  costUsd: 2.39
  interventions: 0
artifacts:
  - type: game
    src: /play/heat-check/gemini-4-neon--antigravity/index.html
    poster: /media/heat-check/gemini-4-neon--antigravity/poster.jpg
    caption: self-contained 1600x900 canvas + webaudio build. drag back to shoot, ` for debug overlay.
---

- **build**: single-file `index.html` (~174 KB), vanilla JS, 2D canvas, procedural WebAudio, zero external assets or forbidden sandbox APIs.
- **physics**: fixed `1/240s` substepped loop shared identically between live flight and the dotted aim preview; two solid rim points, backboard capsule, hardwood floor, Verlet cloth net, and spin-coupled bounces.
- **courts & bosses**: 8 seeded courts introducing spring pads (added mechanic), wind, bumpers, moving hoops, breakable glass, jumping defenders, portals, and low gravity; court 4 (`the rim protector`) uses a telegraphed 4-phase block/cooldown cadence, court 8 (`prod is down`) cycles live arena outages.
- **commits**: 18 upgrades (all 6 required plus 12 more, including risk/reward tradeoffs like `overclock`, `zero gravity`, and `cold start`).
- **self-testing**: ran 3 browser QA passes and fixed moving-hoop net inversion on court 8 init, debug `1–8` vs commit picker `1–3` key conflict, debug collider/panel layering, and terminal feed overlap.
- **time & cost**: 23 min (23m 19s). main agent used 168,036 uncached input, 1,894,331 cached input, and 106,944 output tokens (~$2.39 at Gemini 4 Neon standard API rates: $3/1M input, $0.15/1M cached read, $15/1M output; excludes the separate Flash browser QA subagent turns).
