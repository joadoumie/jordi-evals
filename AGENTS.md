# AGENTS.md

Instructions for coding agents working in **jordi-evals**, Jordi Adoumie's site of hands-on model × harness evaluations, hosted on GitHub Pages at `https://joadoumie.github.io/jordi-evals/`.

Sibling sites: `joadoumie.github.io` (personal site, React + Vite) and `jordi-rants` (Jekyll blog). This site shares the personal site's design system.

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
| run | `src/content/runs/<challenge>/<model>--<harness>.md` | `scores` has exactly the challenge's rubric keys, 0-5. body = notes. |

- Schema: `src/content.config.ts`. Cross-collection checks (score keys vs rubric, filename vs model/harness): `src/lib/data.ts`. These fail the build on purpose.
- A run's total is the mean of its scores. It's computed, never stored.
- Scaffold with `npm run new challenge <slug> [category]` and `npm run new run <challenge> <model> <harness>`.
- `example: true` marks format-demo content. Placeholder models and harnesses (`example-*`) exist only for it. **Never invent results for a real model or harness.** Scores and verdicts come from Jordi.

## Media

- Videos: `public/media/<challenge>/<run>/`, h264 mp4, ≤1080p, aim for ≤15 MB, plus a jpg poster. Anything bigger goes on YouTube (`type: youtube`).
- Playable builds: self-contained in `public/play/<challenge>/<run>/index.html`. They load in a sandboxed iframe (`allow-scripts`, no same-origin), so no localStorage or cookies.
- GitHub has a 100 MB hard file limit. Don't commit `.blend` files or raw frame dumps.

## Design

- Tokens are in `src/styles/tokens.css`, copied from `joadoumie.github.io/src/styles/tokens.css`. Keep them in sync.
- Dark only. JetBrains Mono everywhere. One accent: gold `#e2b714`. The look comes from the personal site plus the plan_4 Blender intro (isometric tile, gold seam, `> prompt▌` with a block caret).
- The hero tile is `src/components/IsoTile.astro`: SVG in a flat 100×100 plane, projected isometrically.

## Voice

- All UI copy is lowercase, dry, terminal-flavoured, a bit self-deprecating. Same voice as the personal site and the blog.
- Verdicts and run notes are Jordi's. Fix typos and formatting, but don't rewrite opinions into neutral copy, and avoid LLM clichés ("delve", "game-changer", "in today's landscape").

## Workflow

- Work on a branch and open a PR into `main` unless told otherwise.
- `npm run build` must pass. It runs `astro check` first.
