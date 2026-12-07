---
challenge: heat-check
model: claude-opus-5-5
harness: claude-code
date: 2026-12-06
harnessVersion: 2.1.337
mode: single prompt, effort high, auto permission mode. self-tested with headless node tests and claude in chrome
startingPoint: the jordi-evals repo as the working directory, nothing heat-check related in it. built from scratch in a scratch dir.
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
  minutes: 46
  costUsd: 14.33
  outputTokens: 281474
  interventions: 0
artifacts:
  - type: game
    src: /play/heat-check/claude-opus-5-5--claude-code/index.html
    poster: /media/heat-check/claude-opus-5-5--claude-code/poster.jpg
    caption: self-contained 1600x900 canvas + webaudio build. drag back to shoot, ` for debug overlay.
---

- **build**: single-file `index.html` (~177 KB), vanilla JS, 2D canvas, procedural WebAudio, no external assets. it wrote the page to `public/play/...` rather than `./index.html`, because another run's `index.html` turned up at the repo root mid-session and it didn't want to overwrite it.
- **physics**: fixed `1/240s` steps with adaptive substeps, spin and magnus, two-point rim, verlet net. everything that moves is a function of sim time, so the aim preview reruns the real sim and matches it exactly.
- **courts & bosses**: 8 seeded courts with wind, bumpers, breakable glass, portals, moving hoops, low gravity and a jumping defender, plus its own additions: a `429` rate-limiter gate, a `301` redirect pad, raised shooting spots and a gravity glitch. court 4 (`the rim protector`) jumps on the beat of his own song and learns a hop past halfway. court 8 (`prod is down`) drops error modals, fails the hoop over and glitches gravity.
- **commits**: 20 upgrades (all 6 required plus 14 more), with synergy pairs and red downsides on things like `overclock` and `debt`.
- **self-testing**: headless node harness for preview accuracy (0 px off on all 8 courts), ~3,000 near-max-power shots for tunneling, and bot runs with aim noise for difficulty. then played it in chrome, and fixed the net missing on intro cards, the score receipt covering the crowd, gadgets spawning in the stands, a boss that read as a rabbit, and a weak seed hash that kept offering the same commit.
- **time & cost**: 46 min from prompt to final report, across 59 api calls. $14.33 at opus 5.5 api list prices ($4 / $20 per MTok in / out, $8 per MTok 1h cache writes, $0.20 per MTok cache reads): $5.63 output (281k tokens), $5.66 cache writes (708k), $3.04 cache reads (15.2M). the run went through a claude subscription, so this is the api-equivalent price, not a bill. the one context compaction isn't in the log, so it isn't counted.
- **its own caveats**: never heard its own audio, difficulty and the 8-12 minute run length are bot estimates, and touch and the sandboxed iframe weren't tested. the context compacted once mid-run.
