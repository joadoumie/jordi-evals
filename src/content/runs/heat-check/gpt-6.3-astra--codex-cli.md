---
challenge: heat-check
model: gpt-6.3-astra
harness: codex-cli
date: 2026-12-12
harnessVersion: "0.177.3"
mode: single prompt, high reasoning effort, default service tier. tested with node and playwright in headless chrome.
startingPoint: the jordi-evals repo with two earlier heat check runs already present. codex built index.html from scratch at the repo root.
nudges: []

# scores:
#   feel: 0
#   looks: 0
#   depth: 0
#   brief: 0
#   solid: 0
# verdict: one line. what would you tell a friend?

stats:
  minutes: 37
  costUsd: 2.89
  outputTokens: 32812
  tokens: 2750684
  interventions: 0
artifacts:
  - type: game
    src: /play/heat-check/gpt-6.3-astra--codex-cli/index.html
    poster: /media/heat-check/gpt-6.3-astra--codex-cli/poster.png
    caption: drag down and left to aim. release to shoot. press esc to cancel or backtick for debug.
---

- **build** — one html file. canvas draws the arena, the spinning ball and the ascii crowd. web audio handles the music and sound effects.
- **the shot** — the preview and the live ball share a 240 hz simulation. the gold tick on the power meter assumes the hoop stays put and nothing gets in the way.
- **the run** — 8 seeded courts and 19 commits. court 7 adds a rotating paddle. court 8 throws falling debris, wind reversals and power cuts at you.
- **self-testing** — codex cleared all 8 courts with automated shots in a sandboxed chrome iframe. it tested a loss, emulated touch, checked the preview against live shots and raised the targets after the first simulated wins came in too fast. the audio mix and physical phones went untested.
- **time** — 37 min 24 sec from the prompt to the final report, including testing and opening the game pr. the later merges and gallery work are excluded.
- **cost** — $2.89 at [standard api rates](https://developers.openai.com/api/docs/models/gpt-6.3-astra). the 53 model responses used 64,304 uncached input tokens ($8 per million), 2,653,568 cached input tokens ($0.40 per million) and 32,812 output tokens ($40 per million). the output count includes 4,008 reasoning tokens. this estimates the api equivalent from the codex log.
