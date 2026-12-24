#!/usr/bin/env node
// Start a run from a challenge's starter kit, in its own folder outside this repo.
//   npm run kit <challenge> <new folder>
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [slug, target] = process.argv.slice(2);
const die = (msg) => {
  console.error(`✗ ${msg}`);
  process.exit(1);
};

const kits = readdirSync(join(root, 'kits'));
if (!slug || !target) die(`usage: npm run kit <${kits.join(' | ')}> <new folder>`);
if (!kits.includes(slug)) die(`no kit called ${slug}. there is: ${kits.join(', ')}`);
const dest = resolve(process.env.INIT_CWD ?? '.', target);
if (existsSync(dest) && readdirSync(dest).length) die(`${dest} isn't empty`);
mkdirSync(dest, { recursive: true });
// An agent inside this repo would read AGENTS.md, the rubric and everyone else's runs.
const rel = relative(realpathSync(root), realpathSync(dest));
if (!rel.startsWith('..') && !isAbsolute(rel)) die('pick a folder outside this repo');

const skip = new Set(['.venv', '.kit', 'node_modules', 'shots', '__pycache__', 'machine.json']);
cpSync(join(root, 'kits', slug, 'files'), dest, { recursive: true, filter: (src) => !skip.has(src.split(/[\\/]/).pop()) });
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const dirty = git('status', '--porcelain', '--', `kits/${slug}`) ? '-dirty' : '';
writeFileSync(join(dest, 'kit.json'), JSON.stringify({ kit: slug, version: git('log', '-1', '--format=%h', '--', `kits/${slug}`) + dirty, created: new Date().toISOString() }, null, 2) + '\n');
spawnSync('git', ['init', '-q'], { cwd: dest }); // some harnesses refuse to work outside a git repo
console.log(`✓ copied the kit to ${dest}`);

for (const step of ['setup', 'doctor']) {
  console.log(`\n${step}:`);
  const { status } = spawnSync(process.execPath, [join(dest, 'kit.mjs'), step], { cwd: dest, stdio: 'inherit' });
  if (status !== 0) die(`${step} found a problem. fix it, then rerun it from the new folder: node kit.mjs ${step}`);
}
console.log(`\n✓ ready. open your harness in ${dest} and paste the prompt.`);
