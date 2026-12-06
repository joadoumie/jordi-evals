---
challenge: example-tic-tac-toe
model: example-model-a
harness: example-harness-x
date: 2026-12-06
scores:
  works: 10
  polish: 8
  code: 9
  autonomy: 10
verdict: did exactly what was asked, and added a little win-line highlight nobody asked for.
stats:
  minutes: 2
  costUsd: 0.04
  tokens: 9800
  interventions: 0
artifacts:
  - type: game
    src: /play/example-tic-tac-toe/example-model-a--example-harness-x/index.html
    poster: /media/example-tic-tac-toe/example-model-a--example-harness-x/poster.png
    caption: playable. click to load.
---

clean single file. state lives in one array, win check is the usual eight lines. the restart button resets everything, including whose turn it is, which is more than i can say for some humans.
