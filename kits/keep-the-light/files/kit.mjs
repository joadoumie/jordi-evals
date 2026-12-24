#!/usr/bin/env node
// One entry point for every tool in the kit: node kit.mjs <command>. See README.md.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const WIN = process.platform === 'win32';
const PY = join(root, '.venv', WIN ? 'Scripts/python.exe' : 'bin/python');
const MACHINE = join(root, 'machine.json');
const MAX_MB = 30;
const [cmd, ...argv] = process.argv.slice(2);

const die = (msg) => {
  console.error(`x ${msg}`);
  process.exit(1);
};
const machine = () => (existsSync(MACHINE) ? JSON.parse(readFileSync(MACHINE, 'utf8')) : {});
const mb = (file) => statSync(file).size / 2 ** 20;
const isSoftware = (renderer) => /swiftshader|llvmpipe|basic render/i.test(renderer ?? '');

// flags: --name value, or --name alone for true. Everything else is positional.
function parse(args, booleans = []) {
  const flags = {};
  const rest = [];
  for (let i = 0; i < args.length; i++) {
    if (!args[i].startsWith('--')) rest.push(args[i]);
    else {
      const key = args[i].slice(2);
      if (booleans.includes(key)) flags[key] = true;
      else if (args[i + 1] === undefined) die(`--${key} needs a value`);
      else flags[key] = args[++i];
    }
  }
  return { flags, rest };
}

function python(args, opts = {}) {
  if (!existsSync(PY)) die('no .venv here. run: node kit.mjs setup');
  return spawnSync(PY, args, {
    stdio: 'inherit',
    ...opts,
    env: { ...process.env, PYTHONPATH: join(root, 'tools'), PYTHONUTF8: '1', KIT_MACHINE: MACHINE, ...opts.env },
  });
}

// --- setup -----------------------------------------------------------------

function setup() {
  const run = (line) => {
    console.log(`> ${line}`);
    if (spawnSync(line, { shell: true, stdio: 'inherit', cwd: root }).status !== 0) die(`failed: ${line}`);
  };
  if (Number(process.versions.node.split('.')[0]) < 22) die(`node 22 or newer needed, this is ${process.version}`);

  if (!existsSync(PY)) {
    const probe = 'import sys; sys.exit(0 if sys.version_info[:2] == (3, 13) and sys.maxsize > 2**32 else 1)';
    const found = [['py', '-3.13'], ['python3.13'], ['python3'], ['python']].find(
      ([bin, ...pre]) => spawnSync(bin, [...pre, '-c', probe], { stdio: 'ignore' }).status === 0,
    );
    if (found) {
      console.log(`> ${found.join(' ')} -m venv .venv`);
      if (spawnSync(found[0], [...found.slice(1), '-m', 'venv', join(root, '.venv')], { stdio: 'inherit' }).status !== 0)
        die('could not create .venv');
    } else {
      die(
        'blender 5.3 needs 64-bit python 3.13 exactly.' +
          (WIN ? '\n  winget install -e --id Python.Python.3.13\n  then open a new terminal and rerun setup.' : ''),
      );
    }
  }
  console.log('> pip install blender (a few hundred MB the first time)');
  if (python(['-m', 'pip', 'install', '--disable-pip-version-check', '-q', '-r', join(root, 'requirements.txt')]).status !== 0)
    die('pip install failed');
  run('npm ci --no-audit --no-fund');
  if (!process.env.KIT_SKIP_BROWSER) run('npx playwright install chromium');
  console.log('\nsetup done. next: node kit.mjs doctor');
}

// --- browser ---------------------------------------------------------------

const GPU_ARGS = ['--ignore-gpu-blocklist', '--enable-gpu', '--force_high_performance_gpu'];

async function launch({ headed = machine().browser?.mode === 'headed', args = [] } = {}) {
  const { chromium } = await import('playwright');
  return chromium.launch({ channel: 'chromium', headless: !headed, args: [...GPU_ARGS, ...args] });
}

// The page exactly as the evals site embeds it: a sandboxed 16:9 iframe, no network.
async function openBuild(browser, html, { width = 1600, height = 900 } = {}) {
  const file = resolve(html);
  if (!existsSync(file)) die(`no such file: ${html}`);
  mkdirSync(join(root, '.kit'), { recursive: true });
  const wrapper = join(root, '.kit', 'frame.html');
  const { pathToFileURL } = await import('node:url');
  writeFileSync(
    wrapper,
    `<!doctype html><style>body{margin:0;background:#000}iframe{border:0;display:block;width:100vw;height:100vh}</style>
<iframe sandbox="allow-scripts" src="${pathToFileURL(file)}"></iframe>`,
  );
  const page = await browser.newPage({ viewport: { width, height } });
  const problems = [];
  page.on('console', (m) => {
    // software webgl prints a readback warning for every screenshot
    if (['error', 'warning'].includes(m.type()) && !/GL Driver Message/.test(m.text())) problems.push(`${m.type()}: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`uncaught: ${e.message}`));
  await page.route(/^(https?|wss?):/, (route) => {
    problems.push(`blocked network request: ${route.request().url()}`);
    return route.abort();
  });
  await page.goto(pathToFileURL(wrapper).href);
  const el = await page.waitForSelector('iframe');
  const frame = await el.contentFrame();
  await frame.waitForLoadState('load');
  await el.focus();
  return { page, frame, problems };
}

function report(problems) {
  if (!problems.length) return console.log('page errors: none');
  console.log(`page errors and warnings (${problems.length}):`);
  for (const p of [...new Set(problems)].slice(0, 20)) console.log(`  ${p}`);
}

// Tile images into one labelled sheet, so a whole set can be checked in one look.
async function sheet(browser, items, out, columns = 3) {
  const cells = items.map(({ file, label }) => {
    const data = readFileSync(file).toString('base64');
    return `<figure><img src="data:image/png;base64,${data}"><figcaption>${label}</figcaption></figure>`;
  });
  const page = await browser.newPage({ viewport: { width: 1920, height: 100 } });
  await page.setContent(`<style>body{margin:0;background:#111;display:grid;gap:4px;grid-template-columns:repeat(${Math.min(columns, items.length)},1fr)}
figure{margin:0;position:relative}img{width:100%;display:block}figcaption{position:absolute;left:0;top:0;background:#000b;color:#fff;font:16px monospace;padding:4px 8px}</style>${cells.join('')}`);
  await page.screenshot({ path: out, fullPage: true });
  await page.close();
}

// --- shoot: drive the packed page and take screenshots ----------------------

const KEYS = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', esc: 'Escape', space: 'Space', tick: 'Backquote' };
const DEFAULT_STEPS = ['1', '2', '3', '4', '5', '6'].map((k) => `${k} shot:view-${k}`).join(' ');

async function shoot() {
  const { flags, rest } = parse(argv, ['clay']);
  const out = resolve(flags.out ?? 'shots');
  const settle = Number(flags.settle ?? 600);
  mkdirSync(out, { recursive: true });
  const browser = await launch();
  try {
    const { page, problems } = await openBuild(browser, rest[0] ?? 'dist/index.html');
    const { width, height } = page.viewportSize();
    await page.waitForTimeout(Number(flags.load ?? 3000));
    const taken = [];
    const steps = flags.steps ?? (flags.clay ? `c ${DEFAULT_STEPS}` : DEFAULT_STEPS);
    for (const step of steps.trim().split(/\s+/)) {
      const [verb, a, b] = step.split(':');
      const point = (s) => s.split(',').map(Number);
      if (verb === 'shot') {
        if (!/^[\w-]+$/.test(a ?? '')) die(`shot needs a plain name: ${step}`);
        const file = join(out, `${a}.png`);
        await page.waitForTimeout(settle);
        await page.screenshot({ path: file });
        taken.push({ file, label: a });
      } else if (verb === 'wait') await page.waitForTimeout(Number(a));
      else if (verb === 'hold') {
        await page.keyboard.down(KEYS[a] ?? a);
        await page.waitForTimeout(Number(b));
        await page.keyboard.up(KEYS[a] ?? a);
      } else if (verb === 'click') await page.mouse.click(...point(a));
      else if (verb === 'drag') {
        const [dx, dy] = point(a);
        await page.mouse.move(width / 2, height / 2);
        await page.mouse.down();
        await page.mouse.move(width / 2 + dx, height / 2 + dy, { steps: 20 });
        await page.mouse.up();
      } else if (a === undefined) await page.keyboard.press(KEYS[verb] ?? verb);
      else die(`unknown step: ${step}`);
    }
    if (taken.length > 1) {
      const all = join(out, 'sheet.png');
      await sheet(browser, taken, all);
      console.log(`sheet: ${all}`);
    }
    for (const t of taken) console.log(`shot:  ${t.file}`);
    report(problems);
  } finally {
    await browser.close();
  }
}

// --- fps: uncapped frame times for each fixed view ---------------------------

const rendererOf = (frame) =>
  frame.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' });
    if (!gl) return null;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  });

async function fps() {
  const { flags, rest } = parse(argv);
  const headed = WIN || process.platform === 'darwin' || !!process.env.DISPLAY || !!process.env.WAYLAND_DISPLAY;
  const browser = await launch({ headed, args: ['--disable-gpu-vsync', '--disable-frame-rate-limit'] });
  try {
    const { page, frame, problems } = await openBuild(browser, rest[0] ?? 'dist/index.html');
    const renderer = await rendererOf(frame);
    console.log(`gpu: ${renderer}`);
    if (isSoftware(renderer)) console.log('! software rendering. these numbers say nothing about a real gpu.');
    await page.waitForTimeout(Number(flags.load ?? 3000));
    for (const key of (flags.views ?? '1,2,3,4,5,6').split(',')) {
      await page.keyboard.press(key);
      await page.waitForTimeout(800);
      const ms = await frame.evaluate(
        (duration) =>
          new Promise((done) => {
            const times = [];
            const start = performance.now();
            let last = start;
            requestAnimationFrame(function tick(now) {
              times.push(now - last);
              last = now;
              if (now - start < duration) requestAnimationFrame(tick);
              else done(times.slice(1));
            });
          }),
        2000,
      );
      ms.sort((a, b) => a - b);
      const mean = ms.reduce((a, b) => a + b, 0) / ms.length;
      const p95 = ms[Math.floor(ms.length * 0.95)];
      console.log(`view ${key}: ${(1000 / mean).toFixed(0)} fps mean, ${p95.toFixed(1)} ms p95 ${p95 <= 1000 / 60 ? 'ok' : '(over the 16.7 ms budget)'}`);
    }
    report(problems);
  } finally {
    await browser.close();
  }
}

// --- pack: one self-contained html file --------------------------------------

async function pack() {
  const { flags, rest } = parse(argv);
  const entry = resolve(rest[0] ?? 'src/main.js');
  const out = resolve(flags.out ?? 'dist/index.html');
  if (!existsSync(entry)) die(`no such file: ${entry}`);
  const { build } = await import('esbuild');
  const binary = ['.glb', '.bin', '.png', '.jpg', '.jpeg', '.webp', '.avif', '.ktx2', '.hdr', '.exr', '.wasm', '.wav', '.mp3', '.ogg'];
  const text = ['.glsl', '.vert', '.frag', '.txt'];
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    minify: true,
    format: 'iife',
    target: 'es2022',
    write: false,
    outfile: 'bundle.js',
    logLevel: 'warning',
    loader: Object.fromEntries([...binary.map((e) => [e, 'binary']), ...text.map((e) => [e, 'text'])]),
  }).catch(() => die('bundle failed'));
  const js = result.outputFiles.find((f) => f.path.endsWith('.js')).text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
  const template = join(dirname(entry), 'index.html');
  const html = existsSync(template)
    ? readFileSync(template, 'utf8')
    : '<!doctype html><meta charset="utf-8"><title>keep the light</title><style>html,body{margin:0;height:100%;overflow:hidden;background:#000}</style><body><!-- bundle --></body>';
  if (!html.includes('<!-- bundle -->')) die(`${template} needs a <!-- bundle --> comment where the script goes`);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html.replace('<!-- bundle -->', () => `<script>${js}</script>`));
  const size = mb(out);
  console.log(`packed ${out} (${size.toFixed(1)} MB)`);
  if (size > MAX_MB) die(`over the ${MAX_MB} MB limit`);
}

// --- render: contact sheet of a .blend or .glb --------------------------------

async function render() {
  const { flags, rest } = parse(argv, ['clay', 'lit']);
  if (!rest[0]) die('usage: node kit.mjs render <file.blend|file.glb> [--clay] [--lit] [--only name] [--from x,y,z --to x,y,z]');
  const name = flags.out ?? join('shots', basename(rest[0], extname(rest[0])) + (flags.only ? `-${flags.only.replace(/[^\w-]/g, '_')}` : '') + (flags.clay ? '-clay' : '') + '.png');
  const out = resolve(name);
  const tmp = join(root, '.kit', `render-${process.pid}`);
  mkdirSync(tmp, { recursive: true });
  mkdirSync(dirname(out), { recursive: true });
  const args = [join(root, 'tools/render.py'), resolve(rest[0]), `--dir=${tmp}`];
  for (const [k, v] of Object.entries(flags)) if (k !== 'out') args.push(v === true ? `--${k}` : `--${k}=${v}`);
  try {
    if (python(args).status !== 0) die('render failed');
    const views = JSON.parse(readFileSync(join(tmp, 'views.json'), 'utf8'));
    const browser = await launch();
    try {
      await sheet(browser, views.map((v) => ({ file: join(tmp, `${v}.png`), label: v })), out);
    } finally {
      await browser.close();
    }
    console.log(`sheet: ${out}`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

// --- doctor: is the gpu really doing the work? ---------------------------------

async function doctor() {
  const info = {
    checked: new Date().toISOString(),
    os: `${os.version()} ${os.release()} ${os.arch()}`,
    cpu: `${os.cpus()[0]?.model.trim()} x${os.cpus().length}`,
    ramGB: Math.round(os.totalmem() / 2 ** 30),
    node: process.version,
  };
  let bad = 0;
  const line = (ok, label, detail) => {
    if (!ok) bad++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${label.padEnd(16)} ${detail}`);
  };
  mkdirSync(join(root, '.kit'), { recursive: true });
  rmSync(MACHINE, { force: true });

  // Each device renders in its own process: a bad gpu driver can take the process down with it.
  const probe = (...args) => {
    const r = python([join(root, 'tools/probe.py'), ...args], { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', timeout: 300_000 });
    const json = r.stdout?.split('\n').find((l) => l.startsWith('PROBE '));
    return json ? JSON.parse(json.slice(6)) : { error: (r.error?.message ?? r.stderr?.trim().split('\n').pop()) || `exited ${r.status ?? r.signal}` };
  };
  const blender = probe('list');
  line(!blender.error, 'blender', blender.error ?? `${blender.version}, imports fine`);
  info.blender = blender.version;
  info.cycles = { backend: 'CPU', devices: blender.devices ?? [] };
  if (!blender.error) {
    const cpu = probe('render', 'CPU');
    line(!cpu.error, 'cycles cpu', cpu.error ?? `${cpu.seconds}s for the test frame`);
    info.cycles.cpuSeconds = cpu.seconds;
    if (blender.backend) {
      const gpu = probe('render', blender.backend);
      line(!gpu.error, 'cycles gpu', gpu.error ? `${blender.backend}: ${gpu.error}. renders will use the cpu.` : `${gpu.seconds}s on ${blender.backend}: ${gpu.device}`);
      if (!gpu.error) Object.assign(info.cycles, { backend: blender.backend, device: gpu.device, gpuSeconds: gpu.seconds });
    } else line(false, 'cycles gpu', 'blender sees no gpu. renders will use the cpu. try updating the graphics driver.');
  }

  // A tiny model through the whole pipeline: blender -> glb -> pack -> sandboxed iframe.
  const tmp = join(root, '.kit', 'doctor');
  mkdirSync(tmp, { recursive: true });
  const glb = probe('export', join(tmp, 'test.glb'));
  line(!glb.error, 'glb export', glb.error ?? 'textured mesh exported');
  if (!glb.error) {
    writeFileSync(join(tmp, 'main.js'), readFileSync(join(root, 'tools/doctor-page.js')));
    const packed = spawnSync(process.execPath, [join(root, 'kit.mjs'), 'pack', join(tmp, 'main.js'), '--out', join(tmp, 'index.html')], { encoding: 'utf8' });
    line(packed.status === 0, 'pack', packed.status === 0 ? 'one html file' : packed.stderr.trim());
    if (packed.status === 0) {
      let best = null;
      for (const mode of ['headless', 'headed']) {
        let browser;
        try {
          browser = await launch({ headed: mode === 'headed' });
          const { frame, problems } = await openBuild(browser, join(tmp, 'index.html'));
          const state = await frame
            .waitForFunction(() => window.doctor, null, { timeout: 15_000 })
            .then((h) => h.jsonValue())
            .catch(() => 'the test page never finished');
          const renderer = await rendererOf(frame);
          const result = { mode, renderer, software: isSoftware(renderer), state, problems };
          if (!best || (best.software && !result.software)) best = result;
        } catch (e) {
          console.log(`     ${mode} browser did not work: ${e.message.split('\n')[0]}`);
        } finally {
          await browser?.close();
        }
        if (best && !best.software) break;
      }
      if (!best) line(false, 'browser', 'could not run the test page');
      else {
        line(best.state === 'ok' && !best.problems.length, 'sandboxed page', best.problems[0] ?? best.state);
        line(!best.software, 'browser gpu', `${best.renderer} (${best.mode})`);
        info.browser = { mode: best.mode, renderer: best.renderer };
      }
    }
  }
  rmSync(tmp, { recursive: true, force: true });
  writeFileSync(MACHINE, JSON.stringify(info, null, 2) + '\n');
  console.log(`\nwrote machine.json. ${bad ? `${bad} problem(s) above.` : 'everything works.'}`);
  process.exitCode = bad ? 1 : 0;
}

const commands = {
  setup,
  doctor,
  render,
  shoot,
  fps,
  pack,
  blender: () => {
    if (!argv[0]) die('usage: node kit.mjs blender <script.py> [args]');
    process.exitCode = python(argv).status ?? 1;
  },
};
if (!Object.hasOwn(commands, cmd ?? '')) die(`usage: node kit.mjs <${Object.keys(commands).join(' | ')}>\nsee README.md`);
await commands[cmd]();
