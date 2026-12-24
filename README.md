# jordi-evals

> same prompt, different models, different harnesses.

hands-on evals of coding agents: games, code, blender renders, 3d prints, maybe some writing. live at **https://joadoumie.github.io/jordi-evals/**.

sibling of [jordi rants](https://joadoumie.github.io/jordi-rants/) (the blog) and [joadoumie.github.io](https://joadoumie.github.io/) (home).

## run it

```sh
nvm use          # node 22 (astro 6 needs >= 22.12)
npm install
npm run dev      # http://localhost:4321/jordi-evals/
npm run build    # astro check + static build into dist/
```

pushing to `main` deploys via `.github/workflows/deploy.yml`. every pr gets the same build as a check.

## check on the agents

```sh
npm run try                  # every agent worktree + open pr, and the pages each one touches
npm run try <branch|pr#|bit> # serve it on a free port, open the page it changed
npm run try:clean            # drop worktrees whose pr merged
```

agents start with `npm run worktree <branch>` and never work in the main checkout. rules in [AGENTS.md](AGENTS.md).

## add an eval

```sh
npm run new challenge pong-in-one-file game     # src/content/challenges/pong-in-one-file.mdx
npm run new run pong-in-one-file claude-opus-5-5 claude-code
```

- **challenge** = one prompt + a 3-5 criterion rubric (`src/content/challenges/<slug>.mdx`)
- **run** = one model × harness attempt, scored 0-10 per rubric key (`src/content/runs/<challenge>/<model>--<harness>.md`)
- models and harnesses are registered in `src/content/models.yaml` and `src/content/harnesses.yaml`
- some challenges have a starter kit in `kits/`. `npm run kit <challenge> <model> <harness>` makes a ready folder outside this repo and copies the prompt. `npm run kit collect <challenge> <model> <harness>` brings the build back, with time, tokens and cost read from the harness's log
- media → `public/media/<challenge>/<run>/`, playable builds → `public/play/<challenge>/<run>/index.html`

the build fails if a run's score keys don't match its challenge's rubric, or if its filename doesn't match its model/harness.

see [AGENTS.md](AGENTS.md) for the full conventions.
