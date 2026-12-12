#!/usr/bin/env node
// Scaffold content.
//   npm run new challenge <slug> [category]
//   npm run new run <challenge> <model> <harness>
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const today = new Date().toISOString().slice(0, 10);
const CATEGORIES = ['game', 'code', 'writing', 'blender', 'print', 'other'];
const [kind, ...args] = process.argv.slice(2);

function die(msg) {
  console.error(`✗ ${msg}`);
  process.exit(1);
}

function write(rel, body) {
  const path = join(root, rel);
  if (existsSync(path)) die(`${rel} already exists`);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, body);
  console.log(`✓ wrote ${rel}`);
}

function ids(file) {
  // top-level yaml keys, no yaml dependency needed
  return readFileSync(join(root, file), 'utf8')
    .split('\n')
    .map((l) => l.match(/^([a-z0-9][a-z0-9.-]*):\s*$/)?.[1])
    .filter(Boolean);
}

function rubricKeys(slug) {
  const src = readFileSync(join(root, 'src/content/challenges', `${slug}.mdx`), 'utf8');
  const fm = src.split(/^---$/m)[1] ?? '';
  return [...fm.matchAll(/^\s*- key:\s*([a-z0-9-]+)/gm)].map((m) => m[1]);
}

if (kind === 'challenge') {
  const [slug, category = 'other'] = args;
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) die('usage: npm run new challenge <kebab-slug> [category]');
  if (!CATEGORIES.includes(category)) die(`category must be one of: ${CATEGORIES.join(', ')}`);

  write(
    `src/content/challenges/${slug}.mdx`,
    `---
title: ${slug.replace(/-/g, ' ')}
short: ${slug.replace(/-/g, ' ')}
summary: one line on what this tests and why it's interesting.
category: ${category}
status: planned
date: ${today}
tags: []
prompt: |
  the exact prompt every run gets. paste it verbatim.
rubric:
  - key: works
    label: works
    desc: does it do the thing?
  - key: quality
    label: quality
    desc: how good is the thing?
  - key: autonomy
    label: autonomy
    desc: 10 = zero nudges from me. lose two points per intervention.
---

## setup

- what the environment looks like before the prompt goes in
- anything the harness is allowed (or not allowed) to use
`,
  );
  mkdirSync(join(root, 'src/content/runs', slug), { recursive: true });
  console.log(`  next: edit the prompt + rubric, then \`npm run new run ${slug} <model> <harness>\``);
} else if (kind === 'run') {
  const [challenge, model, harness] = args;
  if (!challenge || !model || !harness) die('usage: npm run new run <challenge> <model> <harness>');
  if (!existsSync(join(root, 'src/content/challenges', `${challenge}.mdx`))) die(`no challenge "${challenge}"`);

  const models = ids('src/content/models.yaml');
  const harnesses = ids('src/content/harnesses.yaml');
  if (!models.includes(model)) die(`unknown model "${model}". known: ${models.join(', ')} (add it to src/content/models.yaml)`);
  if (!harnesses.includes(harness)) die(`unknown harness "${harness}". known: ${harnesses.join(', ')} (add it to src/content/harnesses.yaml)`);

  const keys = rubricKeys(challenge);
  const slug = `${model}--${harness}`;
  write(
    `src/content/runs/${challenge}/${slug}.md`,
    `---
challenge: ${challenge}
model: ${model}
harness: ${harness}
date: ${today}

# --- setup (shown verbatim on the run page) ---
harnessVersion: ""        # e.g. 2.1.337
mode: ""                  # e.g. "/loop, self-paced" or "plan mode, then auto-accept"
startingPoint: ""         # what existed before the prompt went in
# prompt: |               # only if this run got different words than the challenge
nudges: []
  # - text: |
  #     exactly what you typed
  #   note: why

# --- jordi's verdict: leave these out until scored ---
# scores:
${keys.map((k) => `#   ${k}: 0`).join('\n')}
# verdict: one line. what would you tell a friend?

stats:
  minutes: 0
  # every billed token class from the run's log, summed over all its api calls
  # (dedupe responses by id). cost is computed from this, never typed in.
  usage:
    calls: 0
    input: 0          # uncached input
    cacheWrite: 0     # leave 0 if the provider doesn't charge for writes
    cacheRead: 0      # a.k.a. cached input
    output: 0         # reasoning included
    # reasoning: 0    # the thinking part of output, if the log splits it
    rates: { input: 0, cacheWrite: 0, cacheRead: 0, output: 0 }   # $ per million tokens
    # ratesSource: https://...
    # note: what isn't counted, e.g. subagents or an unlogged compaction
artifacts: []
  # - type: video
  #   src: /media/${challenge}/${slug}/run.mp4
  #   poster: /media/${challenge}/${slug}/poster.jpg
  # - type: game
  #   src: /play/${challenge}/${slug}/index.html
  #   poster: /media/${challenge}/${slug}/poster.png   # 16:9, used as the thumbnail
  # - type: image
  #   src: /media/${challenge}/${slug}/shot.png
  #   alt: describe it
  # - type: youtube
  #   id: VIDEO_ID
  # - type: repo
  #   href: https://github.com/joadoumie/...
---

notes. what happened, where it got stuck, what surprised you.
`,
  );
  console.log(`  media goes in public/media/${challenge}/${slug}/ · games in public/play/${challenge}/${slug}/`);
} else {
  die('usage: npm run new challenge <slug> [category]  |  npm run new run <challenge> <model> <harness>');
}
