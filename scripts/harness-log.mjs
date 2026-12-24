// Reads what a harness logged about one run: prompts, active time, tokens, versions.
// A run is found by its folder: the folder's random id shows up in every harness's logs.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { zstdDecompressSync } from 'node:zlib';

const PRICES = 'https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json';
const CCUSAGE = 'ccusage@20.1.4';
const ZERO = { calls: 0, input: 0, cacheWrite: 0, cacheWrite1h: 0, cacheRead: 0, output: 0, reasoning: 0 };
const COUNTS = Object.keys(ZERO);

/**
 * @returns {Promise<{ prompts: {text: string, at: number}[], minutes: number | null, version?: string,
 *   mode: string[], closing?: string, usage: object | null, missing: string[] }>}
 * `run` is { id, since }: the folder's random id, and when the folder was made (ms).
 */
export async function readRun(harness, model, run) {
  const reader = { 'claude-code': claude, 'codex-cli': codex, antigravity, cursor }[harness];
  if (!reader) throw new Error(`no log reader for ${harness}. add one to scripts/harness-log.mjs`);
  const log = reader(run);
  if (!log.prompts.length) throw new Error(`found no ${harness} session for this run`);
  log.prompts.sort((a, b) => a.at - b.at);
  const { usage, note } = log.calls.length ? await price(log.calls, model) : { usage: null, note: [] };
  if (usage) usage.note = [...note, ...log.notes, "priced at the api's list rates, whatever plan it ran on."].join(' ');
  return {
    prompts: log.prompts,
    minutes: activeMinutes(log.prompts, log.times),
    version: log.version,
    mode: log.mode,
    closing: log.closing,
    usage,
    missing: usage ? [] : ['tokens and cost'],
  };
}

/** Time spent working: from each prompt to the last thing logged before the next one. */
export function activeMinutes(prompts, times) {
  const sorted = [...times].sort((a, b) => a - b);
  let ms = 0;
  prompts.forEach(({ at }, i) => {
    const until = prompts[i + 1]?.at ?? Infinity;
    const last = sorted.findLast((t) => t >= at && t < until);
    if (last) ms += last - at;
  });
  return ms ? Math.max(1, Math.round(ms / 60_000)) : null;
}

// --- shared --------------------------------------------------------------------

function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => join(e.parentPath, e.name));
}

function jsonl(file) {
  const raw = readFileSync(file);
  const text = (file.endsWith('.zst') ? zstdDecompressSync(raw) : raw).toString('utf8');
  return text.split('\n').flatMap((line) => {
    try {
      const value = JSON.parse(line);
      return value && typeof value === 'object' ? [value] : [];
    } catch {
      return []; // a line cut off by a crash
    }
  });
}

const uniq = (list) => [...new Set(list.filter(Boolean))];
const textOf = (content) =>
  typeof content === 'string' ? content : (content ?? []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
// `claude-x-20260922`, `gemini-x-high` and `gpt-x` are all the same model at the same price
const baseModel = (name) => name.replace(/(-(\d{8}|thinking|minimal|low|medium|high|xhigh|max))+$/, '');
const sameModel = (a, b) => baseModel(a).replaceAll('.', '-') === baseModel(b).replaceAll('.', '-');

// --- claude code ------------------------------------------------------------------

export function claude({ id }) {
  const root = join(process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude'), 'projects');
  const files = (existsSync(root) ? readdirSync(root) : []).filter((d) => d.includes(id)).flatMap((d) => walk(join(root, d))).filter((f) => f.endsWith('.jsonl'));
  const prompts = [];
  const times = [];
  const byId = new Map();
  const states = new Map(); // session -> last cost-state
  const [versions, efforts, permissions] = [[], [], []];
  let closing;
  let closedAt = 0;

  for (const file of files) {
    for (const d of jsonl(file)) {
      if (d.type === 'cost-state') states.set(d.sessionId, d);
      const at = Date.parse(d.timestamp);
      if (!at) continue;
      const side = d.isSidechain;
      if (d.type === 'assistant' && d.message?.usage && d.message.model !== '<synthetic>') {
        times.push(at);
        versions.push(d.version);
        if (!side) efforts.push(d.effort);
        // one response is logged as several lines. the last one has the final counts
        const first = byId.get(d.message.id)?.at ?? at;
        byId.set(d.message.id, { at: first, session: d.sessionId, model: d.message.model, u: d.message.usage });
        const said = textOf(d.message.content).trim();
        if (!side && said && at >= closedAt) [closing, closedAt] = [said, at];
      } else if (d.type === 'user' && d.toolUseResult) times.push(at);
      else if (d.type === 'user' && !side && !d.isMeta && !d.isCompactSummary) {
        const text = textOf(d.message?.content).trim();
        const human = d.origin ? d.origin.kind === 'human' : !/^(<|\[Request interrupted)/.test(text);
        if (human && text && !/^<(local-)?command-/.test(text)) {
          prompts.push({ text, at });
          permissions.push(d.permissionMode);
        }
      } else if (d.type === 'attachment' && d.attachment?.type === 'queued_command' && !side) {
        // typed while it was still working
        const { prompt, origin } = d.attachment;
        const text = textOf(prompt).trim();
        if (text && (origin ? origin.kind === 'human' : !text.startsWith('<'))) prompts.push({ text, at });
      }
    }
  }

  const calls = [...byId.values()].map(({ at, session, model, u }) => ({
    at,
    session,
    model,
    calls: 1,
    input: u.input_tokens ?? 0,
    cacheWrite: u.cache_creation_input_tokens ?? 0,
    cacheWrite1h: u.cache_creation?.ephemeral_1h_input_tokens ?? 0,
    cacheRead: u.cache_read_input_tokens ?? 0,
    output: u.output_tokens ?? 0,
    reasoning: u.output_tokens_details?.thinking_tokens ?? 0,
  }));

  // Claude Code also keeps its own running total, which includes requests that never reach
  // the transcript (web search, titles, compaction). Add whatever the transcript is short.
  let hidden = false;
  let searches = 0;
  for (const [session, state] of states) {
    const until = state.startTime + state.totalDuration;
    for (const [model, t] of Object.entries(state.modelUsage ?? {})) {
      const seen = sum(calls.filter((c) => c.session === session && c.at <= until && baseModel(c.model) === baseModel(model)));
      searches += t.webSearchRequests ?? 0;
      const total = {
        input: t.inputTokens,
        cacheWrite: t.cacheCreationInputTokens,
        cacheWrite1h: t.cacheCreationEphemeral1hInputTokens,
        cacheRead: t.cacheReadInputTokens,
        output: t.outputTokens,
        reasoning: t.thinkingTokens,
      };
      const rest = Object.fromEntries(Object.entries(total).map(([k, v]) => [k, Math.max(0, (v ?? 0) - seen[k])]));
      if (!Object.values(rest).some(Boolean)) continue;
      hidden = true;
      calls.push({ ...ZERO, ...rest, at: until, session, model, extra: true });
    }
  }
  return {
    prompts,
    times,
    calls,
    closing,
    version: uniq(versions).join(', '),
    mode: [...uniq(efforts).map((e) => `${e} effort`), ...uniq(permissions).map((p) => `${p} permissions`)],
    notes: [
      hidden && "includes requests only claude code's own running total knows about, like web search and compaction. they aren't in the call count.",
      searches && `${searches} web searches also have a per-search fee, not included.`,
    ].filter(Boolean),
  };
}

// --- codex ------------------------------------------------------------------------

export function codex({ id, since = 0 }) {
  const home = process.env.CODEX_HOME ?? join(homedir(), '.codex');
  const files = ['sessions', 'archived_sessions']
    .flatMap((d) => walk(join(home, d)))
    .filter((f) => /rollout-.*\.jsonl(\.zst)?$/.test(f) && statSync(f).mtimeMs >= since);
  const prompts = [];
  const times = [];
  const calls = [];
  const seen = new Set(); // a forked subagent's log can repeat its parent's events
  const [versions, efforts, approvals] = [[], [], []];
  let closing;
  let closedAt = 0;

  for (const file of files) {
    const rows = jsonl(file);
    const meta = rows.find((r) => r.type === 'session_meta')?.payload;
    if (!meta?.cwd?.includes(id)) continue;
    versions.push(meta.cli_version);
    const side = typeof meta.source === 'object' && meta.source !== null && !('custom' in meta.source);
    let model;
    let lastTotal;
    for (const { type, timestamp, payload: p } of rows) {
      const at = Date.parse(timestamp);
      if (!at || !p) continue;
      if (type === 'turn_context') {
        model = p.model;
        if (!side) {
          efforts.push(p.effort);
          approvals.push(typeof p.approval_policy === 'string' ? p.approval_policy : null);
        }
      }
      if (type === 'response_item' || type === 'event_msg') if (p.type !== 'user_message') times.push(at);
      if (type !== 'event_msg') continue;
      if (p.type === 'user_message' && !side) {
        // the ide extension puts its own context in front of what was typed
        const text = (p.message ?? '').split(/^## My request for Codex:\s*$/m).pop().trim();
        if (text) prompts.push({ text, at });
      } else if (p.type === 'agent_message' && !side && p.message && at >= closedAt) [closing, closedAt] = [p.message.trim(), at];
      else if (p.type === 'token_count' && p.info?.last_token_usage) {
        // sent again on every rate limit update, so only count it when the total moved
        const total = JSON.stringify(p.info.total_token_usage);
        const key = total + JSON.stringify(p.info.last_token_usage);
        const repeat = total === lastTotal || seen.has(key);
        lastTotal = total;
        seen.add(key);
        const u = p.info.last_token_usage;
        const cacheRead = u.cached_input_tokens ?? 0;
        const cacheWrite = u.cache_write_input_tokens ?? 0;
        if (repeat || !(u.input_tokens || u.output_tokens)) continue;
        calls.push({ ...ZERO, model, calls: 1, input: Math.max(0, u.input_tokens - cacheRead - cacheWrite), cacheRead, cacheWrite, output: u.output_tokens, reasoning: u.reasoning_output_tokens ?? 0 });
      }
    }
  }
  return {
    prompts,
    times,
    calls,
    closing,
    version: uniq(versions).join(', '),
    mode: [...uniq(efforts).map((e) => `${e} effort`), ...uniq(approvals).map((a) => `approvals: ${a}`)],
    notes: [],
  };
}

// --- antigravity --------------------------------------------------------------------

// Tokens are in one sqlite file per conversation, in a private binary format that ccusage
// can read. Prompts and times are in a plain transcript next to it.
export function antigravity({ id, since = 0 }) {
  const roots = ['antigravity', 'antigravity-ide', 'antigravity-cli'].map((d) => join(homedir(), '.gemini', d));
  const prompts = [];
  const times = [];
  const dbs = [];
  let closing;
  let closedAt = 0;
  const mentions = (file) => existsSync(file) && statSync(file).mtimeMs >= since && readFileSync(file).includes(id);

  for (const root of roots) {
    const transcript = (conversation) => join(root, 'brain', conversation, '.system_generated/logs/transcript.jsonl');
    const listed = [
      ...walk(join(root, 'conversations')).filter((f) => f.endsWith('.db')).map((f) => basename(f, '.db')),
      ...(existsSync(join(root, 'brain')) ? readdirSync(join(root, 'brain')) : []),
    ];
    for (const conversation of uniq(listed)) {
      const db = join(root, 'conversations', `${conversation}.db`);
      if (![db, `${db}-wal`, transcript(conversation)].some(mentions)) continue;
      if (existsSync(db)) dbs.push(db);
      if (!existsSync(transcript(conversation))) continue;
      for (const row of jsonl(transcript(conversation))) {
        const at = Date.parse(row.created_at);
        if (!at) continue;
        if (row.source === 'USER_EXPLICIT') {
          const text = (/<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/.exec(row.content)?.[1] ?? row.content ?? '').trim();
          if (text) prompts.push({ text, at });
        } else {
          times.push(at);
          if (row.type === 'PLANNER_RESPONSE' && row.content && !row.tool_calls?.length && at >= closedAt) [closing, closedAt] = [row.content.trim(), at];
        }
      }
    }
  }
  const version = spawnSync('antigravity --version', { shell: true, encoding: 'utf8', timeout: 15_000 });
  return {
    prompts,
    times,
    calls: dbs.length ? ccusage('antigravity', dbs) : [],
    closing,
    version: version.status === 0 ? version.stdout.trim().split('\n')[0].trim() : undefined,
    mode: [],
    notes: ["tokens read from antigravity's database with ccusage, which doesn't count calls."],
  };
}

function ccusage(agent, dbs) {
  // give it copies of this run's conversations only, so nothing else is counted
  const dir = mkdtempSync(join(tmpdir(), 'run-usage-'));
  try {
    mkdirSync(join(dir, 'conversations'));
    for (const db of dbs)
      for (const end of ['', '-wal', '-shm']) if (existsSync(db + end)) copyFileSync(db + end, join(dir, 'conversations', basename(db) + end));
    const out = spawnSync(`npx --yes ${CCUSAGE} ${agent} session --json --offline`, {
      shell: true,
      encoding: 'utf8',
      maxBuffer: 2 ** 26,
      env: { ...process.env, ANTIGRAVITY_DATA_DIR: dir, DO_NOT_TRACK: '1' },
    });
    if (out.status !== 0) throw new Error(`ccusage failed: ${out.stderr.trim().split('\n').pop()}`);
    return JSON.parse(out.stdout).sessions.flatMap((s) => {
      const rows = s.modelBreakdowns.map((m) => ({
        ...ZERO,
        model: m.modelName,
        input: m.inputTokens,
        cacheWrite: m.cacheCreationTokens ?? 0,
        cacheRead: m.cacheReadTokens ?? 0,
        output: m.outputTokens,
      }));
      // Thinking is billed as output, but only shows up here as a gap in the session's total.
      const thinking = s.totalTokens - rows.reduce((t, r) => t + r.input + r.cacheWrite + r.cacheRead + r.output, 0);
      const main = rows.sort((x, y) => y.output - x.output)[0];
      if (main && thinking > 0) {
        main.output += thinking;
        main.reasoning = thinking;
      }
      return rows;
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// --- cursor -------------------------------------------------------------------------

// Cursor keeps no token counts on disk, but tells hooks. `npm run kit` puts a hook in the
// run folder that writes each event to cursor.jsonl next to it.
export function cursor({ log }) {
  const rows = existsSync(log) ? jsonl(log) : [];
  const stops = new Map(); // totals for a turn, sent once per generation and again if it's retried
  for (const { event: e } of rows) if (e.hook_event_name === 'stop' && e.input_tokens != null) stops.set(e.generation_id, e);
  const said = rows.filter(({ event: e }) => e.hook_event_name === 'afterAgentResponse' && e.text);
  return {
    prompts: rows.filter(({ event: e }) => e.hook_event_name === 'beforeSubmitPrompt' && e.prompt?.trim()).map(({ at, event: e }) => ({ text: e.prompt.trim(), at })),
    times: rows.filter(({ event: e }) => e.hook_event_name !== 'beforeSubmitPrompt').map((r) => r.at),
    calls: [...stops.values()].map((e) => ({
      ...ZERO,
      model: e.model,
      // input_tokens includes both cache counts
      input: Math.max(0, e.input_tokens - (e.cache_read_tokens ?? 0) - (e.cache_write_tokens ?? 0)),
      cacheRead: e.cache_read_tokens ?? 0,
      cacheWrite: e.cache_write_tokens ?? 0,
      output: e.output_tokens ?? 0,
    })),
    closing: said.at(-1)?.event.text.trim(),
    version: uniq(rows.map((r) => r.event.cursor_version)).join(', '),
    mode: [],
    notes: ["from cursor's hooks, which leave out subagents and don't count calls."],
  };
}

// --- money ---------------------------------------------------------------------------

function sum(rows) {
  const t = { ...ZERO };
  for (const r of rows) for (const k of COUNTS) t[k] += r[k] ?? 0;
  return t;
}

async function price(calls, model) {
  const response = await fetch(process.env.KIT_PRICES ?? PRICES).catch((e) => ({ ok: false, status: e.cause?.code ?? e.message }));
  if (!response.ok) throw new Error(`could not get list prices (${response.status}). nothing was written, try again.`);
  return bucket(calls, model, await response.json());
}

/** Group calls by model and price tier. The tested model is the main entry, the rest go in `others`. */
export function bucket(calls, model, prices) {
  const buckets = new Map();
  const unpriced = new Set();
  for (const c of calls) {
    const name = !c.model || sameModel(c.model, model) ? baseModel(model) : baseModel(c.model);
    const p = ['', 'gemini/', 'xai/', 'deepseek/', 'moonshot/'].map((prefix) => prices[prefix + name]).find((x) => x?.input_cost_per_token != null);
    if (!p) {
      unpriced.add(name);
      continue;
    }
    // some models cost more per token once a single request passes a context size
    const context = c.input + c.cacheRead + c.cacheWrite;
    const tier = c.extra ? undefined : Object.keys(p)
      .map((k) => /^input_cost_per_token_above_(\d+)k_tokens$/.exec(k)?.[1])
      .filter((k) => k && context > k * 1000)
      .sort((a, b) => b - a)[0];
    const key = tier ? `${name} over ${tier}k` : name;
    if (!buckets.has(key)) buckets.set(key, { name, tier, p, rows: [] });
    buckets.get(key).rows.push(c);
  }
  if (unpriced.has(baseModel(model)) || !buckets.size) throw new Error(`no list price for ${[...unpriced].join(', ')} yet`);

  const entries = [...buckets].map(([key, { name, tier, p, rows }]) => {
    const t = sum(rows);
    const rate = (kind) => p[`${kind}${tier ? `_above_${tier}k_tokens` : ''}`] ?? p[kind];
    const perMillion = (usd) => Number((usd * 1e6).toFixed(4));
    const write = rate('cache_creation_input_token_cost') ?? p.input_cost_per_token;
    const write1h = rate('cache_creation_input_token_cost_above_1hr') ?? write;
    const share = t.cacheWrite ? t.cacheWrite1h / t.cacheWrite : 0;
    return {
      key,
      name,
      source: p.source,
      usage: {
        ...(t.calls && { calls: t.calls }),
        input: t.input,
        cacheWrite: t.cacheWrite,
        cacheRead: t.cacheRead,
        output: t.output,
        ...(t.reasoning && { reasoning: t.reasoning }),
        rates: {
          input: perMillion(rate('input_cost_per_token')),
          // a mix of 5 minute and 1 hour writes gets the average it really paid
          ...(t.cacheWrite && { cacheWrite: perMillion(write * (1 - share) + write1h * share) }),
          cacheRead: perMillion(rate('cache_read_input_token_cost') ?? rate('input_cost_per_token')),
          output: perMillion(rate('output_cost_per_token')),
        },
      },
    };
  });
  const main = entries.filter((e) => e.name === baseModel(model)).sort((a, b) => b.usage.output - a.usage.output)[0];
  if (!main) throw new Error(`the log says this run used ${entries.map((e) => e.name).join(', ')}, not ${model}. nothing was written.`);
  const others = entries.filter((e) => e !== main).map((e) => ({ model: e.key, ...e.usage }));
  return {
    usage: { ...main.usage, ...(others.length && { others }), ...(main.source && { ratesSource: main.source }) },
    note: unpriced.size ? [`not counted, no list price: ${[...unpriced].join(', ')}.`] : [],
  };
}
