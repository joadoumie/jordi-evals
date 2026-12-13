#!/usr/bin/env node
// Worktrees for parallel agents, and one command to look at what any of them made.
//   npm run worktree <branch>          agents: a fresh worktree + branch off origin/main, deps installed
//   npm run try                        list every agent worktree and open pr, with the pages each one touches
//   npm run try <branch | pr# | bit>   serve that work on a free port and open the page it changed
//   npm run try:clean [branch]         remove worktrees whose pr is merged or closed (or the named one)
//
// Works from the main checkout or from inside any worktree. Everything lands in <main>/.worktrees/,
// which is gitignored, skipped by astro check (dot dir) and by the dev server's file watcher.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { createServer } from 'node:net';
import { basename, join, relative, resolve } from 'node:path';

const BASE = '/jordi-evals';
const [cmd, ...args] = process.argv.slice(2);

function die(msg) {
  console.error(`✗ ${msg}`);
  process.exit(1);
}

function git(argv, cwd = MAIN) {
  return execFileSync('git', argv, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function tryGit(argv, cwd = MAIN) {
  try {
    return git(argv, cwd);
  } catch {
    return null;
  }
}

function gh(argv) {
  const r = spawnSync('gh', argv, { cwd: MAIN, encoding: 'utf8', timeout: 15000 });
  return r.status === 0 ? r.stdout.trim() : null;
}

// ---------------------------------------------------------------- worktrees

function listWorktrees(cwd) {
  const out = execFileSync('git', ['worktree', 'list', '--porcelain'], { cwd, encoding: 'utf8' });
  return out
    .trim()
    .split(/\n\n+/)
    .map((block) => {
      const w = {};
      for (const line of block.split('\n')) {
        const [k, ...rest] = line.split(' ');
        const v = rest.join(' ');
        if (k === 'worktree') w.path = v;
        else if (k === 'branch') w.branch = v.replace(/^refs\/heads\//, '');
        else if (k === 'detached') w.detached = true;
        else if (k === 'prunable') w.prunable = true;
      }
      return w;
    });
}

const all = listWorktrees(process.cwd());
const MAIN = all[0].path; // git always lists the main checkout first
const HOME = join(MAIN, '.worktrees');
const others = () => listWorktrees(MAIN).slice(1).filter((w) => !w.prunable && existsSync(w.path));
const slug = (branch) => branch.replace(/[^a-zA-Z0-9._-]+/g, '-');
const rel = (p) => (relative(process.cwd(), p).startsWith('../..') ? p : relative(process.cwd(), p) || '.');
const label = (w) => w.branch ?? `${basename(w.path)} (detached)`;

function dirty(dir) {
  return (tryGit(['status', '--porcelain'], dir) ?? '').split('\n').filter(Boolean).length;
}

function changedFiles(dir) {
  const base = tryGit(['merge-base', 'HEAD', 'origin/main'], dir) ?? 'origin/main';
  // diff against the working tree, so uncommitted work counts too
  const tracked = tryGit(['diff', '--name-only', '--diff-filter=d', base], dir) ?? '';
  const untracked = tryGit(['ls-files', '--others', '--exclude-standard'], dir) ?? '';
  return [...new Set(`${tracked}\n${untracked}`.split('\n').filter(Boolean))];
}

function pagesFor(files) {
  const runs = new Set();
  const rest = new Set();
  for (const f of files) {
    let m;
    if ((m = f.match(/^src\/content\/runs\/([^/]+)\/([^/]+)\.mdx?$/))) runs.add(`runs/${m[1]}/${m[2]}/`);
    else if ((m = f.match(/^public\/(?:play|media)\/([^/]+)\/([^/]+)\//))) runs.add(`runs/${m[1]}/${m[2]}/`);
    else if ((m = f.match(/^src\/content\/challenges\/([^/]+)\.mdx?$/))) rest.add(`challenges/${m[1]}/`);
  }
  const pages = [...runs, ...rest];
  if (!pages.length && files.some((f) => f.startsWith('src/') || f.startsWith('public/'))) pages.push('');
  return pages;
}

const gamesFor = (files) =>
  [...new Set(files.map((f) => f.match(/^public\/(play\/[^/]+\/[^/]+\/)index\.html$/)?.[1]).filter(Boolean))];

// html files sitting at the worktree root: a build still in progress, before it moves to public/play/
const looseFor = (files) => files.filter((f) => /^[^/]+\.html$/.test(f));

function installDeps(dir) {
  if (existsSync(join(dir, 'node_modules'))) return;
  const mainModules = join(MAIN, 'node_modules');
  const lock = (d) => (existsSync(join(d, 'package-lock.json')) ? readFileSync(join(d, 'package-lock.json'), 'utf8') : '');
  const flags = { darwin: ['-cR'], linux: ['-R', '--reflink=auto'] }[process.platform];
  if (flags && existsSync(mainModules) && lock(dir) === lock(MAIN)) {
    console.log('· copying node_modules from the main checkout (same lockfile)');
    if (spawnSync('cp', [...flags, mainModules, join(dir, 'node_modules')], { stdio: 'inherit' }).status === 0) return;
    rmSync(join(dir, 'node_modules'), { recursive: true, force: true });
  }
  console.log('· npm ci');
  if (spawnSync('npm', ['ci', '--no-audit', '--no-fund'], { cwd: dir, stdio: 'inherit' }).status !== 0) {
    die(`npm ci failed in ${rel(dir)}`);
  }
}

function fetchOrigin() {
  if (tryGit(['fetch', '-q', 'origin']) === null) console.log('· git fetch failed, using what is already local');
}

const hasRef = (ref) => tryGit(['rev-parse', '--verify', '-q', ref]) !== null;

// check out an existing local or remote branch into .worktrees/
function addWorktree(branch) {
  const dir = join(HOME, slug(branch));
  if (existsSync(dir)) die(`${rel(dir)} exists but isn't a worktree of ${branch}. look at it, then remove it.`);
  if (hasRef(`refs/heads/${branch}`)) git(['worktree', 'add', '-q', dir, branch]);
  else git(['worktree', 'add', '-q', '--track', '-b', branch, dir, `origin/${branch}`]);
  return dir;
}

// ---------------------------------------------------------------- npm run worktree <branch>

function cmdNew() {
  const [branch] = args;
  if (!branch || !/^[a-z0-9][a-z0-9._/-]*$/.test(branch) || branch === 'main') {
    die('usage: npm run worktree <branch>   e.g. heat-check/claude-opus-5-5--claude-code or design/run-page-tweaks');
  }
  fetchOrigin();
  const taken = others().find((w) => w.branch === branch);
  let dir;
  if (taken) {
    if (taken.path !== join(HOME, slug(branch))) {
      die(`${branch} is already checked out at ${taken.path}. another agent may be on it: pick another branch name.`);
    }
    dir = taken.path; // re-running is safe: same branch, same place
    console.log(`· ${branch} already has a worktree, reusing it`);
  } else if (hasRef(`refs/heads/${branch}`) || hasRef(`refs/remotes/origin/${branch}`)) {
    console.log(`· ${branch} already exists, checking it out (not starting fresh)`);
    dir = addWorktree(branch);
  } else {
    dir = join(HOME, slug(branch));
    if (existsSync(dir)) die(`${rel(dir)} already exists. look at it before removing it.`);
    git(['worktree', 'add', '-q', '--no-track', '-b', branch, dir, 'origin/main']);
  }
  installDeps(dir);
  console.log(`
✓ worktree ready
  path    ${dir}
  branch  ${branch} (off origin/main @ ${git(['rev-parse', '--short', 'origin/main'])})

  next: cd ${dir}
  every command from here on runs in there, never in ${MAIN}.
  jordi checks your work with: npm run try ${branch}`);
}

// ---------------------------------------------------------------- npm run try [target]

function resolveTarget(q) {
  const wts = others();
  if (/^#?\d+$/.test(q)) {
    const n = q.replace('#', '');
    const head = gh(['pr', 'view', n, '--json', 'headRefName', '-q', '.headRefName']);
    if (!head) die(`couldn't look up pr #${n}. is gh installed and logged in?`);
    q = head;
  }
  const abs = resolve(q);
  if (abs === MAIN) return MAIN;
  const exact = wts.find((w) => w.branch === q || w.path === abs || basename(w.path) === q);
  if (exact) return exact.path;

  const fuzzy = wts.filter((w) => label(w).includes(q));
  if (fuzzy.length === 1) return fuzzy[0].path;
  if (fuzzy.length > 1) die(`"${q}" matches ${fuzzy.length} worktrees, be more specific:\n${fuzzy.map((w) => `  ${label(w)}`).join('\n')}`);

  // not checked out anywhere yet: find the branch locally or on origin and give it a worktree
  fetchOrigin();
  const branches = [
    ...new Set(
      (tryGit(['for-each-ref', '--format=%(refname)', 'refs/heads', 'refs/remotes/origin']) ?? '')
        .split('\n')
        .map((r) => r.replace(/^refs\/heads\//, '').replace(/^refs\/remotes\/origin\//, ''))
        .filter((b) => b && b !== 'HEAD' && b !== 'main'),
    ),
  ];
  const hits = branches.includes(q) ? [q] : branches.filter((b) => b.includes(q));
  if (!hits.length) die(`nothing called "${q}": no worktree, branch or pr. \`npm run try\` lists what's there.`);
  if (hits.length > 1) die(`"${q}" matches ${hits.length} branches, be more specific:\n${hits.map((b) => `  ${b}`).join('\n')}`);
  console.log(`· ${hits[0]} isn't checked out anywhere, making a worktree for it`);
  return addWorktree(hits[0]);
}

// astro 6 needs node >= 22.12. use this node if it's new enough, else the newest one a version manager has.
function nodeForAstro() {
  const v = (s) => s.trim().replace(/^v/, '').split('.').map(Number);
  const ok = ([maj, min]) => maj > 22 || (maj === 22 && min >= 12);
  if (ok(v(process.versions.node))) return process.execPath;
  const home = homedir();
  const under = (dir, ...tail) => (existsSync(dir) ? readdirSync(dir).map((n) => join(dir, n, ...tail)) : []);
  const found = [
    ...under(join(process.env.NVM_DIR || join(home, '.nvm'), 'versions', 'node'), 'bin', 'node'),
    ...under(join(home, '.local', 'share', 'fnm', 'node-versions'), 'installation', 'bin', 'node'),
    ...under(join(home, 'Library', 'Application Support', 'fnm', 'node-versions'), 'installation', 'bin', 'node'),
    ...under(join(home, '.volta', 'tools', 'image', 'node'), 'bin', 'node'),
    ...['/opt/homebrew/opt', '/usr/local/opt'].flatMap((d) => ['node@24', 'node@22', 'node'].map((n) => join(d, n, 'bin', 'node'))),
  ]
    .filter((bin) => existsSync(bin))
    .map((bin) => ({ bin, ver: spawnSync(bin, ['--version'], { encoding: 'utf8' }).stdout ?? '' }))
    .filter((n) => n.ver && ok(v(n.ver)))
    .sort((a, b) => v(b.ver).reduce((r, x, i) => r || x - v(a.ver)[i], 0));
  if (!found.length) {
    die(`astro 6 needs node >= 22.12 and this is ${process.version}, with no newer one under nvm, fnm, volta or homebrew.
  install one (\`brew install node@22\`, or \`nvm install 22\`) and rerun.`);
  }
  console.log(`· using node ${found[0].ver.trim()} at ${found[0].bin} (this shell has ${process.version})`);
  return found[0].bin;
}

async function portIsFree(port) {
  for (const host of ['127.0.0.1', '::1', '::']) {
    const ok = await new Promise((done) => {
      const s = createServer();
      s.once('error', (e) => done(e.code === 'EADDRNOTAVAIL' || e.code === 'EAFNOSUPPORT'));
      s.listen(port, host, () => s.close(() => done(true)));
    });
    if (!ok) return false;
  }
  return true;
}

async function freePort(from = 4321) {
  for (let p = from; p < from + 100; p++) if (await portIsFree(p)) return p;
  die(`no free port between ${from} and ${from + 99}`);
}

async function waitFor(href, child, ms = 90000) {
  const until = Date.now() + ms;
  while (Date.now() < until && child.exitCode === null) {
    try {
      await fetch(href, { signal: AbortSignal.timeout(2000) });
      return true;
    } catch {
      await new Promise((r) => setTimeout(r, 400));
    }
  }
  return false;
}

function openInBrowser(href) {
  if (process.env.TRY_NO_OPEN) return;
  const opener = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer.exe' : 'xdg-open';
  try {
    spawn(opener, [href], { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
  } catch {}
}

function cmdList() {
  fetchOrigin();
  const wts = others();
  const prs = JSON.parse(gh(['pr', 'list', '--json', 'number,headRefName,title,isDraft', '--limit', '100']) ?? '[]');
  const prFor = (b) => prs.find((p) => p.headRefName === b);

  console.log(`\n> agent work · ${wts.length} worktree${wts.length === 1 ? '' : 's'}, ${prs.length} open pr${prs.length === 1 ? '' : 's'}\n`);
  for (const w of wts) {
    const files = changedFiles(w.path);
    const pages = pagesFor(files);
    const [when, subject] = (tryGit(['log', '-1', '--format=%cr%x09%s'], w.path) ?? '\t').split('\t');
    const d = dirty(w.path);
    const pr = w.branch && prFor(w.branch);
    console.log(`  ${label(w)}${pr ? `   pr #${pr.number}${pr.isDraft ? ' (draft)' : ''}` : ''}`);
    console.log(`    ${rel(w.path)} · last commit ${when}: ${subject}${d ? ` · ${d} uncommitted` : ''}`);
    if (pages.length) console.log(`    touches ${pages.map((p) => `/${p}`).join(', ')}`);
    for (const f of looseFor(files)) console.log(`    loose build ${join(w.path, f)}`);
    console.log('');
  }
  const remote = prs.filter((p) => !wts.some((w) => w.branch === p.headRefName));
  if (remote.length) {
    console.log('  open prs with no local worktree (try makes one):');
    for (const p of remote) console.log(`    #${p.number}  ${p.headRefName}  ${p.title}`);
    console.log('');
  }
  if (!wts.length && !remote.length) console.log('  nothing in flight. suspiciously quiet.\n');
  console.log('  npm run try <branch | pr# | any unique bit of the name>');
}

async function cmdTry() {
  if (!args.length) return cmdList();
  const node = nodeForAstro();

  const dir = resolveTarget(args[0]);
  const branch = tryGit(['branch', '--show-current'], dir) || '(detached)';
  // a worktree jordi made just to look at a branch follows its upstream; an agent's own one is left alone
  if (dir.startsWith(HOME) && !dirty(dir) && tryGit(['rev-parse', '--abbrev-ref', '@{u}'], dir)) {
    tryGit(['merge', '--ff-only', '-q', '@{u}'], dir);
  }
  installDeps(dir);

  const files = changedFiles(dir);
  const pages = pagesFor(files);
  const port = await freePort();
  const root = `http://localhost:${port}${BASE}/`;
  const astro = join(dir, 'node_modules', 'astro', 'bin', 'astro.mjs');
  const child = spawn(node, [astro, 'dev', '--port', String(port)], { cwd: dir, stdio: 'inherit' });
  child.on('exit', (code) => process.exit(code ?? 0));
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));

  if (!(await waitFor(root, child))) return;
  const [when, subject] = (tryGit(['log', '-1', '--format=%cr%x09%s'], dir) ?? '\t').split('\t');
  const d = dirty(dir);
  console.log(`
> try ${branch}
  from    ${dir}
  commit  ${when}: ${subject}${d ? `  (+${d} uncommitted)` : ''}
  site    ${root}`);
  for (const p of pages.filter(Boolean)) console.log(`  page    ${root}${p}`);
  for (const g of gamesFor(files)) console.log(`  game    ${root}${g}   (full window, no iframe)`);
  for (const f of looseFor(files)) console.log(`  loose   file://${join(dir, f)}   (not in public/play/ yet)`);
  console.log('  ctrl-c to stop. `npm run try:clean` once it has merged.\n');
  openInBrowser(`${root}${pages[0] ?? ''}`);
}

// ---------------------------------------------------------------- npm run try:clean [target]

function remove(w, why) {
  const d = dirty(w.path);
  if (d) return console.log(`· kept ${label(w)}: ${d} uncommitted change${d === 1 ? '' : 's'}`);
  if (resolve(process.cwd()).startsWith(w.path)) return console.log(`· kept ${label(w)}: you're standing in it`);
  git(['worktree', 'remove', w.path]);
  if (w.branch && why !== 'asked') tryGit(['branch', '-d', w.branch]);
  console.log(`✓ removed ${rel(w.path)} (${why})`);
}

function cmdClean() {
  fetchOrigin();
  tryGit(['worktree', 'prune']);
  if (args.length) {
    const q = args[0];
    const w = others().find((x) => x.branch === q || x.path === resolve(q) || basename(x.path) === q);
    if (!w) die(`no worktree for "${q}". \`npm run try\` lists them.`);
    return remove(w, 'asked');
  }
  const done = JSON.parse(gh(['pr', 'list', '--state', 'all', '--json', 'headRefName,state', '--limit', '200']) ?? 'null');
  if (!done) die('needs gh to see which prs merged. name one instead: npm run try:clean <branch>');
  // only the ones under .worktrees/: other harnesses keep their own worktrees elsewhere and manage them
  const mine = others().filter((w) => w.path.startsWith(HOME + '/') && w.branch);
  let n = 0;
  for (const w of mine) {
    const prs = done.filter((p) => p.headRefName === w.branch);
    if (prs.length && prs.every((p) => p.state !== 'OPEN')) {
      remove(w, prs.some((p) => p.state === 'MERGED') ? 'merged' : 'closed');
      n++;
    }
  }
  if (!n) console.log('· nothing merged or closed to clean up');
}

// ----------------------------------------------------------------

if (cmd === 'new') cmdNew();
else if (cmd === 'try') await cmdTry();
else if (cmd === 'clean') cmdClean();
else die('usage: node scripts/wt.mjs new <branch> | try [target] | clean [target]');
