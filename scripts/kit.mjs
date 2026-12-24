#!/usr/bin/env node
// Runs for challenges that have a starter kit. One clone of this repo is enough.
//   npm run kit <challenge> <model> <harness>          a private folder, ready to go, prompt on the clipboard
//   npm run kit collect <challenge> <model> <harness>  bring the finished build back as a run
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readRun } from './harness-log.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const collecting = args[0] === 'collect';
const [slug, model, harness] = collecting ? args.slice(1) : args;
const die = (msg) => {
  console.error(`✗ ${msg}`);
  process.exit(1);
};

const kits = readdirSync(join(root, 'kits'));
if (!slug || !model || !harness) die(`usage: npm run kit [collect] <${kits.join(' | ')}> <model> <harness>`);
if (!kits.includes(slug)) die(`no kit called ${slug}. there is: ${kits.join(', ')}`);
for (const [kind, id] of [['models', model], ['harnesses', harness]]) {
  const known = [...readFileSync(join(root, `src/content/${kind}.yaml`), 'utf8').matchAll(/^([a-z0-9][a-z0-9.-]*):\s*$/gm)].map((m) => m[1]);
  if (!known.includes(id)) die(`"${id}" isn't in src/content/${kind}.yaml. known: ${known.join(', ')}`);
}

// The folder name says nothing about whose run it is, and `ls ..` from inside shows only
// itself. That hides runs from each other. It doesn't lock them: same user, same disk.
const pair = `${model}--${harness}`;
const id = createHash('sha256').update(`${slug}/${pair}`).digest('hex').slice(0, 10);
const runs = resolve(process.env.KIT_RUNS ?? join(homedir(), 'kit-runs'));
const dir = join(runs, id, slug);
const cursorLog = join(runs, id, 'cursor.jsonl');

if (collecting) await collect();
else start();

function start() {
  if (existsSync(join(dir, 'dist/index.html'))) die(`${pair} already has a build in ${dir}\n  bring it back: npm run kit collect ${slug} ${pair.replace('--', ' ')}`);
  if (existsSync(join(dir, 'kit.json'))) console.log(`✓ picking up the folder from last time: ${dir}`);
  else {
    mkdirSync(dir, { recursive: true });
    // An agent inside this repo would read AGENTS.md, the rubric and everyone else's runs.
    const rel = relative(realpathSync(root), realpathSync(dir));
    if (!rel.startsWith('..') && !isAbsolute(rel)) die('KIT_RUNS has to be outside this repo');
    const skip = new Set(['.venv', '.kit', 'node_modules', 'shots', '__pycache__', 'machine.json']);
    cpSync(join(root, 'kits', slug, 'files'), dir, { recursive: true, filter: (src) => !skip.has(src.split(/[\\/]/).pop()) });
    const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim();
    const dirty = git('status', '--porcelain', '--', `kits/${slug}`) ? '-dirty' : '';
    const version = git('log', '-1', '--format=%h', '--', `kits/${slug}`) + dirty;
    spawnSync('git', ['init', '-q'], { cwd: dir }); // some harnesses refuse to work outside a git repo
    writeFileSync(join(dir, 'kit.json'), JSON.stringify({ kit: slug, version, created: new Date().toISOString() }, null, 2) + '\n');
    if (harness === 'cursor') watchCursor();
    console.log(`✓ new folder: ${dir}`);
  }

  for (const step of ['setup', 'doctor']) {
    console.log(`\n${step}:`);
    const { status } = spawnSync(process.execPath, [join(dir, 'kit.mjs'), step], { cwd: dir, stdio: 'inherit' });
    if (status !== 0 && !(step === 'doctor' && process.env.KIT_ALLOW_PROBLEMS)) die(`${step} found a problem. fix it and run the same command again.`);
  }

  // Instructions the harness would add on its own, which other harnesses won't get.
  const personal = { 'claude-code': ['.claude/CLAUDE.md'], 'codex-cli': ['.codex/AGENTS.md'], antigravity: ['.gemini/GEMINI.md'] };
  const extra = [...(personal[harness] ?? []), 'AGENTS.md', 'CLAUDE.md', 'GEMINI.md'].map((f) => join(homedir(), f)).filter((f) => existsSync(f) && statSync(f).size);
  if (extra.length) console.log(`\n! this harness may also read your personal instructions. move them away for the run:\n  ${extra.join('\n  ')}`);

  const copied = copy(prompt());
  console.log(`\n✓ ready. ${copied ? 'the prompt is on your clipboard.' : `copy the prompt from the ${slug} page.`}

  1. open ${harness} in this folder, with ${model} picked:
     ${dir}
  2. paste, send, and leave it alone.
  3. when it's done: npm run kit collect ${slug} ${model} ${harness}`);
}

// Cursor doesn't store token counts, but it does pass them to hooks. Log those next to the run.
function watchCursor() {
  const hooks = join(dir, '.cursor');
  mkdirSync(hooks, { recursive: true });
  const command = 'node .cursor/log.mjs';
  const events = ['beforeSubmitPrompt', 'afterAgentResponse', 'afterShellExecution', 'afterFileEdit', 'stop'];
  writeFileSync(join(hooks, 'hooks.json'), JSON.stringify({ version: 1, hooks: Object.fromEntries(events.map((e) => [e, [{ command }]])) }, null, 2) + '\n');
  writeFileSync(
    join(hooks, 'log.mjs'),
    `// Records timing and token counts for the eval. Not part of the task.
import { appendFileSync, readFileSync } from 'node:fs';
const event = JSON.parse(readFileSync(0, 'utf8').replace(/^\\uFEFF/, ''));
for (const big of ['output', 'edits']) delete event[big];
appendFileSync(new URL('../../cursor.jsonl', import.meta.url), JSON.stringify({ at: Date.now(), event }) + '\\n');
console.log(event.hook_event_name === 'beforeSubmitPrompt' ? '{"continue":true}' : '{}');
`,
  );
}

function prompt() {
  const lines = readFileSync(join(root, 'src/content/challenges', `${slug}.mdx`), 'utf8').split(/\r?\n/);
  const from = lines.indexOf('prompt: |') + 1;
  if (!from) die(`no "prompt: |" block in ${slug}.mdx`);
  const length = lines.slice(from).findIndex((l) => l && !l.startsWith('  '));
  return lines.slice(from, from + length).map((l) => l.slice(2)).join('\n').trim();
}

function copy(text) {
  const [bin, ...flags] =
    process.platform === 'win32'
      ? ['powershell', '-NoProfile', '-Command', '[Console]::InputEncoding = [Text.UTF8Encoding]::new($false); Set-Clipboard -Value ([Console]::In.ReadToEnd())']
      : process.platform === 'darwin'
        ? ['pbcopy']
        : ['wl-copy'];
  return spawnSync(bin, flags, { input: text, stdio: ['pipe', 'ignore', 'ignore'] }).status === 0;
}

async function collect() {
  const entry = join(root, 'src/content/runs', slug, `${pair}.md`);
  if (!existsSync(join(dir, 'kit.json'))) die(`no run for ${pair}. it would be in ${dir}`);
  if (existsSync(entry)) die(`${relative(root, entry)} already exists`);
  for (const f of ['dist/index.html', 'dist/world.glb']) if (!existsSync(join(dir, f))) die(`the run didn't leave a ${f}`);

  const kit = JSON.parse(readFileSync(join(dir, 'kit.json'), 'utf8'));
  const log = await readRun(harness, model, { id, since: Date.parse(kit.created), log: cursorLog }).catch((e) => die(e.message));
  const [first, ...later] = log.prompts;
  const plain = (text) => text.replace(/\s+/g, ' ').trim();
  const changed = plain(first.text) !== plain(prompt());
  const mode = [later.length ? `one prompt and ${later.length} nudge${later.length > 1 ? 's' : ''}` : 'one prompt', ...log.mode].join(', ');
  console.log(`✓ read the ${harness} log: ${log.minutes ?? '?'} min, ${mode}`);

  // The same six views for every run, lit and in clay, plus the thumbnail.
  const shots = join(dir, 'shots', 'collect');
  for (const [name, flags] of [['lit', []], ['clay', ['--clay']]]) {
    console.log(`\n${name} views:`);
    const { status } = spawnSync(process.execPath, [join(dir, 'kit.mjs'), 'shoot', ...flags, '--out', join(shots, name)], { cwd: dir, stdio: 'inherit' });
    if (status !== 0) die('could not take the screenshots');
  }

  const play = join(root, 'public/play', slug, pair);
  const media = join(root, 'public/media', slug, pair);
  mkdirSync(play, { recursive: true });
  mkdirSync(media, { recursive: true });
  copyFileSync(join(dir, 'dist/index.html'), join(play, 'index.html'));
  copyFileSync(join(dir, 'dist/world.glb'), join(play, 'world.glb'));
  copyFileSync(join(shots, 'lit/view-1.png'), join(media, 'poster.png'));
  copyFileSync(join(shots, 'lit/sheet.png'), join(media, 'views.png'));
  copyFileSync(join(shots, 'clay/sheet.png'), join(media, 'clay.png'));

  const machine = existsSync(join(dir, 'machine.json')) ? JSON.parse(readFileSync(join(dir, 'machine.json'), 'utf8')) : {};
  const specs = [machine.cpu, machine.ramGB && `${machine.ramGB} GB`, machine.cycles?.device ?? 'no gpu for blender', machine.os].filter(Boolean).join(', ');
  const day = new Date(first.at);
  const data = {
    challenge: slug,
    model,
    harness,
    date: [day.getFullYear(), day.getMonth() + 1, day.getDate()].map((n) => String(n).padStart(2, '0')).join('-'),
    ...(log.version && { harnessVersion: log.version }),
    mode,
    startingPoint: `the ${slug} kit at ${kit.version}, in its own folder outside the repo. ${specs}.`,
    ...(changed && { prompt: first.text }),
    nudges: later.map(({ text }) => ({ text })),
    stats: { ...(log.minutes && { minutes: log.minutes }), interventions: later.length, ...(log.usage && { usage: log.usage }) },
    artifacts: [
      { type: 'game', src: `/play/${slug}/${pair}/index.html`, poster: `/media/${slug}/${pair}/poster.png` },
      { type: 'image', src: `/media/${slug}/${pair}/views.png`, alt: 'the six fixed views' },
      { type: 'image', src: `/media/${slug}/${pair}/clay.png`, alt: 'the six fixed views in clay' },
      { type: 'model3d', src: `/play/${slug}/${pair}/world.glb` },
    ],
  };
  const closing = log.closing ? `its closing report, verbatim:\n\n~~~~text\n${log.closing}\n~~~~\n` : '';
  mkdirSync(dirname(entry), { recursive: true });
  writeFileSync(
    entry,
    `---
# read from the ${harness} log by \`npm run kit collect\`
${yaml(data)}

# --- jordi's verdict: leave these out until scored ---
# scores:
${rubricKeys().map((k) => `#   ${k}: 0`).join('\n')}
# verdict: one line. what would you tell a friend?
---

${closing}`,
  );
  console.log(`\n✓ collected: ${relative(root, entry)}`);
  if (changed) console.log('! the first message was not the challenge prompt. the run records what was really sent.');
  if (log.missing.length || !log.minutes) console.log(`! ${harness} did not log ${[...log.missing, !log.minutes && 'the time'].filter(Boolean).join(' or ')}, so the page leaves it out.`);
}

function rubricKeys() {
  const source = readFileSync(join(root, 'src/content/challenges', `${slug}.mdx`), 'utf8');
  return [...source.matchAll(/^\s*- key:\s*([a-z0-9-]+)/gm)].map((m) => m[1]);
}

// Just enough yaml. json strings and numbers are valid yaml.
function yaml(value, indent = '') {
  if (Array.isArray(value)) return value.map((v) => `${indent}- ${yaml(v, `${indent}  `).trimStart()}`).join('\n');
  return Object.entries(value)
    .map(([k, v]) => {
      if (Array.isArray(v) && !v.length) return `${indent}${k}: []`;
      if (v && typeof v === 'object') return `${indent}${k}:\n${yaml(v, `${indent}  `)}`;
      if (typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v)) return `${indent}${k}: ${v}`;
      return `${indent}${k}: ${JSON.stringify(v)}`;
    })
    .join('\n');
}
