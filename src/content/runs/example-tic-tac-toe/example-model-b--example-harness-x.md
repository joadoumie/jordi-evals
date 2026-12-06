---
challenge: example-tic-tac-toe
model: example-model-b
harness: example-harness-x
date: 2026-12-06
scores:
  works: 3
  polish: 2
  code: 3
  autonomy: 3
verdict: looked fine until the first draw, which it declared a win for o.
stats:
  minutes: 6
  costUsd: 0.09
  tokens: 21400
  interventions: 2
artifacts:
  - type: image
    src: /media/example-tic-tac-toe/example-model-b--example-harness-x/draw-bug.svg
    alt: a full tic-tac-toe board with no winning line, captioned "o wins!"
    caption: a full board with no line. "o wins!" (it does not)
---

first attempt pulled in a cdn for confetti, which breaks "no dependencies". i pointed that out (intervention 1). second attempt dropped it but the draw check ran *after* the win check with an off-by-one, so a full board was called for whoever moved last. pointed that out too (intervention 2) and it fixed one of the two code paths.
