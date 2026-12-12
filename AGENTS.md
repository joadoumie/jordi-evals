# AGENTS.md

Instructions for coding agents working in **jordi-evals**, Jordi Adoumie's site of hands-on model × harness evaluations, hosted on GitHub Pages at `https://joadoumie.github.io/jordi-evals/`.

Sibling sites: `joadoumie.github.io` (personal site, React + Vite) and `jordi-rants` (Jekyll blog). This site shares the personal site's palette.

## Stack

- **Astro 6** static site with React islands (`@astrojs/react`) and MDX. Node **22** (`.nvmrc`); Astro 6 refuses to run on Node 20.
- Deployed by `.github/workflows/deploy.yml` on push to `main` (npm ci → npm run build → upload `dist/` → deploy-pages).
- `astro.config.mjs` sets `base: '/jordi-evals'`. **Never hardcode a root-relative URL.** Wrap internal links and asset paths in `url()` from `src/lib/url.ts`. Content frontmatter uses root-relative paths like `/media/...`, and the components pass them through `url()`.

## Content model

| what | where | notes |
|---|---|---|
| model | `src/content/models.yaml` | key = id (e.g. `claude-opus-5-5`). one entry per model version. |
| harness | `src/content/harnesses.yaml` | key = id (e.g. `claude-code`). |
| challenge | `src/content/challenges/<slug>.mdx` | `prompt` is verbatim. `rubric` is 3-5 `{key, label, desc}`. body = setup / method notes. |
| run | `src/content/runs/<challenge>/<model>--<harness>.md` | setup: `harnessVersion`, `mode`, `startingPoint`, optional `prompt` override, and `nudges` (every human message after the prompt, verbatim). verdict: `scores` (exactly the rubric keys, 0-10) + `verdict`, both optional until Jordi scores it. optional `cover`. body = notes. |

- Schema: `src/content.config.ts`. Cross-collection checks (score keys vs rubric, filename vs model/harness): `src/lib/data.ts`. These fail the build on purpose.
- A run's total is the mean of its scores (0-10). It's computed, never stored. The overall board averages each model × harness pair across the challenges it ran.
- Thumbnails: `cover`, else the first game `poster` / image / video `poster` / youtube thumbnail. Give every game a 16:9 `poster`, or it shows as an empty tile.
- Scaffold with `npm run new challenge <slug> [category]` and `npm run new run <challenge> <model> <harness>`.
- **The prompt is part of the product.** Record it verbatim, plus every nudge, with the exact model id and harness version. If the run happened in Claude Code, pull them from the session log (`~/.claude/projects/<dir>/*.jsonl`: `<command-args>` / user turns, `message.model`, `version`) instead of retyping them.
- **Every run records its full token breakdown** in `stats.usage`: `calls`, uncached `input`, `cacheWrite`, `cacheRead`, `output` (plus `reasoning` if the log splits it), the `rates` in $ per million tokens, and a `note` for anything left out (subagents, an unlogged compaction, a subscription standing in for the API). Pull it from the log, never estimate it. In Claude Code, sum `message.usage` over unique `message.id`s in the run's window, and check `usage.cache_creation` for the 5m / 1h write split (1h writes cost 2x input, 5m writes 1.25x). The cost is computed from this in `src/lib/usage.ts`, never stored. `stats.costUsd` / `stats.outputTokens` exist only for old runs whose log is gone, and the build rejects them alongside `usage`.
- A run without `scores` is shown as "awaiting score" and stays off the rankings.
- **Never invent results for a real model or harness.** Scores and verdicts come from Jordi. Notes can describe what a run made, but opinions are his.

## Media

- Videos: `public/media/<challenge>/<run>/`, h264 mp4, ≤1080p, aim for ≤15 MB, plus a jpg poster. Anything bigger goes on YouTube (`type: youtube`).
- Playable builds: self-contained in `public/play/<challenge>/<run>/index.html`. They load in a sandboxed iframe (`allow-scripts`, no same-origin), so no localStorage or cookies.
- GitHub has a 100 MB hard file limit. Don't commit `.blend` files or raw frame dumps.

## Design

- Three places: **scores** (`/`, a ranked board with a test selector and a featured card), **gallery** (`/gallery/`, 16:9 cards), and **run pages** (`/runs/<challenge>/<pair>/`, media left, huge score right). Challenge pages hold the prompt and rubric.
- Tokens are in `src/styles/tokens.css`. Dark only, with the personal site's near-black and gold `#e2b714`.
- **Gold belongs to the leader.** Use it only for the #1 bar or score, plus the wordmark's `>` and caret and focus rings. Everything else is greyscale.
- Geist (sans) for names, scores, and headings. JetBrains Mono only for meta lines, the wordmark, and the prompt.
- No borders or ornaments. Use 8pt spacing (`--s1`…`--s9`), a 12px radius on controls, and 8px on media.

## Voice

- All UI copy is lowercase, dry, terminal-flavoured, a bit self-deprecating. Same voice as the personal site and the blog.
- Verdicts and run notes are Jordi's. Fix typos and formatting, but don't rewrite opinions into neutral copy, and avoid LLM clichés ("delve", "game-changer", "in today's landscape").

## Workflow

- Work on a branch and open a PR into `main` unless told otherwise.
- `npm run build` must pass. It runs `astro check` first.
