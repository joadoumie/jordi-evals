---
challenge: youtube-intro
model: claude-fable-5-2
harness: claude-code
date: 2026-12-06
harnessVersion: 2.1.337
mode: /loop with no interval, so it paces itself and schedules its own wake-ups
startingPoint: first-draft scripts for both intros (common.py, plan1, plan4; ~1,560 lines). no audio, no render pipeline.
nudges: []
scores:
  looks: 8
  brief: 9
  sound: 7
  autonomy: 10
stats:
  minutes: 88
  outputTokens: 306728
  interventions: 0
artifacts:
  - type: video
    src: /media/youtube-intro/claude-fable-5-2--claude-code/plan4-split-tile.mp4
    poster: /media/youtube-intro/claude-fable-5-2--claude-code/plan4-poster.jpg
    caption: plan 4, the split isometric tile. 6.5s, 1080p, cycles.
  - type: video
    src: /media/youtube-intro/claude-fable-5-2--claude-code/plan1-terminal-swish.mp4
    poster: /media/youtube-intro/claude-fable-5-2--claude-code/plan1-poster.jpg
    caption: plan 1, the terminal swish. 7.0s, 1080p, cycles.
---

- **plan 4**: a beveled tile split by a glowing gold seam. circuit board, keycaps, and a `JA1919` chip on one half, a hardwood court with a glass backboard on the other. the swish sends gold ripples back across the traces, then the tile slides left for the `> joadoumie▌` title. `--title "chapter 02"` turns it into a chapter bumper.
- **plan 1**: a typed terminal prompt, a ball on a dotted parabola, a swish through a cloth net, and the lock-up over glowing court lines.
- **sound**: procedural, generated in python (numpy/scipy). key taps, whoosh, swish, synth chord, all keyed off one `timings.py` that the picture uses too.
- **pipeline**: `render.sh plan1|plan4` renders frames, builds the audio, and muxes the mp4. along the way it rewrote most of both scene scripts (+2,030 / −1,354 lines) and added the audio, timing, and render files.
- it rendered full 1080p cuts of both, checked them, and went back in. about an hour and a half, no input from me.
