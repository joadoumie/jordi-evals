# AGENTS.md

Instructions for coding agents working in **jordi-evals**, Jordi Adoumie's site of hands-on model × harness evaluations, hosted on GitHub Pages at `https://joadoumie.github.io/jordi-evals/`.

Sibling sites: `joadoumie.github.io` (personal site, React + Vite) and `jordi-rants` (Jekyll blog). This site shares the personal site's palette.

## Start here: get your own worktree

Several agents, in different harnesses, work in this repo at the same time. **Never edit, build or run anything in the main checkout** (`git rev-parse --git-common-dir` is `.git` there). Before your first edit:

```sh
npm run worktree <branch>   # new branch off a fresh origin/main, in .worktrees/<branch>, node_modules copied in
cd <the path it prints>     # every command from here on runs in there
```

- If your harness already put you in a worktree of your own, for example Claude Code's `--worktree` or the Codex app's worktree mode, stay there and skip this step. Check it: `git rev-parse --git-dir` and `git rev-parse --git-common-dir` should print different paths. Still follow the branch naming below.
- Rerunning `npm run worktree <branch>` is safe. It reuses your worktree and won't make a second one. If it says the branch is checked out somewhere else, another agent is on it: pick another name, never share.
- One task = one worktree = one branch = one PR.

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
- **Every run records its full token breakdown** in `stats.usage`: `calls`, uncached `input`, `cacheWrite`, `cacheRead`, `output` (plus `reasoning` if the log splits it), the `rates` in $ per million tokens, and a `note` for anything left out (subagents, an unlogged compaction, a subscription standing in for the API). Pull it from the log, never estimate it. In Claude Code, sum `message.usage` over unique `message.id`s in the run's window, and check `usage.cache_creation` for the 5m / 1h write split (1h writes cost 2x input, 5m writes 1.25x). Other models the harness called on its own go in `usage.others`. The cost is computed from this in `src/lib/usage.ts`, never stored. `stats.costUsd` / `stats.outputTokens` exist only for old runs whose log is gone, and the build rejects them alongside `usage`.
- A run without `scores` is shown as "awaiting score" and stays off the rankings.
- **Never invent results for a real model or harness.** Scores and verdicts come from Jordi. Notes can describe what a run made, but opinions are his.

## Starter kits

- A challenge that needs tools or art has a kit in `kits/<challenge>/`. Only `files/` is given to the model under test. Whatever makes or tests those files sits next to it.
- `npm run kit <challenge> <model> <harness>` copies the kit to its own folder in `~/kit-runs`, installs it, runs its checks and puts the prompt on the clipboard. The run happens in that folder, never in this repo.
- `npm run kit collect <challenge> <model> <harness>` brings a finished build back: the page, the model, screenshots and a complete run file. Time, nudges, tokens, rates, versions and settings are read from the harness's log by `scripts/harness-log.mjs`, never typed in. What a harness doesn't log is left out, not guessed. Run it from the run's worktree. A new harness needs a reader there, with a test (`npm test`).
- Runs are hidden from each other, not locked away. If you are the model under test, stay in your folder. Don't merge a run until the whole batch is done, because the site is public.
- Once a challenge has a run, its kit and prompt are frozen: a change makes the runs incomparable.
- The `Kit` workflow tests kits on Windows.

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

## Working alongside other agents

**Branches.** A run is `<challenge>/<model>--<harness>`, e.g. `heat-check/claude-opus-5-5--claude-code`. That is the run file's name, so you can't collide with another run. Anything else is `<area>/<short-thing>`, e.g. `design/run-page-hero` or `fix/usage-rounding`.

**Stay in your lane.**
- A run owns `src/content/runs/<challenge>/<pair>.md`, `public/media/<challenge>/<pair>/` and `public/play/<challenge>/<pair>/`. Touch nothing else unless the task says so.
- Shared files: `models.yaml`, `harnesses.yaml`, challenge `.mdx` files, `package.json` / `package-lock.json`, `src/styles/`, `src/components/`, `src/lib/`, `AGENTS.md`. Change them only when the task needs it. In the two yaml files, add your entry and leave the others alone: no reordering, no reformatting. Never add a dependency without asking.
- Never touch another worktree, another agent's branch, or `main`. Don't push to `main`, don't merge a PR, and don't force-push anything but your own branch (`--force-with-lease`, after a rebase).
- Don't run `git stash`. The stash is shared across every worktree. Make a WIP commit instead.
- `npm run dev` moves to the next free port if 4321 is taken. Use the URL it prints, not one you assume, and never kill a server you didn't start.

**If you are the model under test**, the prompt's "current directory" is your worktree root, so build there. Don't open other runs of the same challenge (`src/content/runs/<challenge>/`, `public/play/<challenge>/`, `public/media/<challenge>/`). Once the build is done, it moves to `public/play/<challenge>/<pair>/` with its run file. Never leave an `index.html` or scratch files at the repo root.

**Before you open the PR:**

```sh
git fetch origin && git rebase origin/main   # resolve conflicts in your files only; ask if they're in someone else's
npm run build                                # must pass: astro check + build. CI runs the same on the PR.
git push -u origin <branch>
gh pr create --base main                     # body follows .github/pull_request_template.md
```

Leave the worktree in place after the PR is open. Jordi uses it to check your work, and `npm run try:clean` removes it once the PR merges.

## Hand it back: how Jordi checks your work

Jordi tests any agent's work with one command, run from the main checkout or from any worktree:

```sh
npm run try                     # every agent worktree + open PR, last commit, uncommitted count, pages touched
npm run try <branch | pr# | bit>  # e.g. `npm run try 12` or `npm run try codex`: serves it on a free port, opens the changed page
npm run try:clean               # removes worktrees whose PR merged or closed (never one with uncommitted work)
```

`try` serves the worktree live, uncommitted changes included, so it works mid-run too. A branch that isn't checked out anywhere, e.g. one pushed from another machine, gets a worktree made for it. Several `try`s can run side by side to compare runs.

Your last message and your PR description both end with a **try it** block. It's in the PR template, and it isn't optional:

````md
## try it

```sh
npm run try heat-check/claude-opus-5-5--claude-code
```

- `/jordi-evals/runs/heat-check/claude-opus-5-5--claude-code/`
1. hit play, drag back to shoot. court 4 is the first boss.
2. bank one off the glass and check the dotted preview matches the real arc.
````

- Write page paths, not `localhost:4321` URLs. The port changes from one `try` to the next.
- The steps are what Jordi should do in the first 30 seconds to judge it: what to click, play or compare, and any seed or shortcut that gets to the interesting part.
- Then say what isn't done or felt shaky. Don't bury it.
- If a run is still in progress (a build at the worktree root, not yet in `public/play/`), say so. `npm run try` lists it as a loose build with a `file://` path.

## Workflow

- Worktree + branch + PR for everything, as above, unless Jordi says otherwise in the session.
- `npm run build` must pass. It runs `astro check` first. The `Check` workflow runs it on every PR.
