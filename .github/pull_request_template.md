<!-- every section is required. see "hand it back" in AGENTS.md. -->

## what

<!-- one or two lines. which challenge / run / page, and what changed. -->

## try it

```sh
npm run try <branch>
```

<!-- the page(s) to open, written as paths under /jordi-evals/ (the port changes each time) -->
- `/jordi-evals/runs/<challenge>/<model>--<harness>/`

<!-- what to click, play or compare, in about 30 seconds -->
1.

## run record

<!-- only for runs. delete if this pr adds no run. -->
- model id: `` · harness + version: ``
- prompt: verbatim from the challenge / overridden in the run file
- nudges: 0 <!-- or how many, all recorded verbatim in the run file -->
- usage: pulled from <!-- which log --> · not counted: <!-- subagents, compaction, nothing -->
- scores / verdict: left blank for jordi

## not done / weird

<!-- known bugs, shortcuts, anything you weren't sure about. "nothing" is a valid answer. -->

## checks

- [ ] worked only in my own worktree, branched off a fresh `origin/main`
- [ ] rebased on `origin/main` right before pushing
- [ ] `npm run build` passes
- [ ] no leftover files at the repo root (a stray `index.html`, scratch scripts, renders)
