// npm test (the antigravity test downloads ccusage the first time)
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { activeMinutes, bucket, readRun } from './harness-log.mjs';

const home = mkdtempSync(join(tmpdir(), 'harness-log-'));
process.env.HOME = process.env.USERPROFILE = home;
process.env.CODEX_HOME = join(home, '.codex');
process.env.CLAUDE_CONFIG_DIR = join(home, '.claude');

const M = 1e-6;
const prices = {
  'claude-opus-5-5': { input_cost_per_token: 4 * M, cache_creation_input_token_cost: 5 * M, cache_creation_input_token_cost_above_1hr: 8 * M, cache_read_input_token_cost: 0.2 * M, output_cost_per_token: 20 * M, source: 'https://example.com/a' },
  'claude-haiku-5-5': { input_cost_per_token: 0.1 * M, cache_read_input_token_cost: 0.01 * M, output_cost_per_token: 0.5 * M },
  'gpt-6.3-astra': { input_cost_per_token: 8 * M, input_cost_per_token_above_272k_tokens: 16 * M, cache_read_input_token_cost: 0.4 * M, cache_read_input_token_cost_above_272k_tokens: 0.8 * M, output_cost_per_token: 40 * M, output_cost_per_token_above_272k_tokens: 60 * M },
  'gemini/gemini-4-neon': { input_cost_per_token: 3 * M, cache_read_input_token_cost: 0.15 * M, output_cost_per_token: 15 * M },
};
process.env.KIT_PRICES = `data:application/json,${encodeURIComponent(JSON.stringify(prices))}`;

const id = 'e826724ae9';
const cwd = `C:\\Users\\me\\kit-runs\\${id}\\keep-the-light`;
const start = Date.UTC(2027, 0, 5, 12);
const at = (minutes) => new Date(start + minutes * 60_000).toISOString();
const write = (file, rows) => {
  mkdirSync(dirname(join(home, file)), { recursive: true });
  writeFileSync(join(home, file), rows.map((r) => JSON.stringify(r)).join('\n') + '\n{"cut off');
};

test('time between a finished turn and the next prompt does not count', () => {
  const t = (m) => m * 60_000;
  assert.equal(activeMinutes([{ at: t(0) }, { at: t(100) }], [t(1), t(30), t(101), t(105)]), 35);
  assert.equal(activeMinutes([{ at: t(0) }], []), null);
});

test('claude code', async () => {
  const say = (n, message, u, extra) => ({ type: 'assistant', timestamp: at(n), sessionId: 's', version: '2.1.358', effort: 'high', message: { id: message, model: 'claude-opus-5-5', content: [{ type: 'text', text: message }], usage: u }, ...extra });
  const u = (output, write = 100) => ({ input_tokens: 2, cache_creation_input_tokens: write, cache_read_input_tokens: 1000, output_tokens: output, cache_creation: { ephemeral_1h_input_tokens: write } });
  const dir = `.claude/projects/C--Users-me-kit-runs-${id}-keep-the-light`;
  write(`${dir}/s.jsonl`, [
    { type: 'user', timestamp: at(0), origin: { kind: 'human' }, permissionMode: 'bypassPermissions', message: { content: 'build it' } },
    say(1, 'a', u(5)),
    say(2, 'a', u(50)), // the same response again, now complete
    { type: 'user', timestamp: at(3), message: { content: [{ type: 'tool_result' }] }, toolUseResult: {} },
    { type: 'user', timestamp: at(3), isMeta: true, message: { content: 'injected' } },
    { type: 'user', timestamp: at(3), origin: { kind: 'human' }, message: { content: '<command-name>/model</command-name>' } },
    { type: 'attachment', timestamp: at(4), attachment: { type: 'queued_command', prompt: '<task-notification>' } },
    { type: 'cost-state', sessionId: 's', startTime: start, totalDuration: 5 * 60_000, modelUsage: { 'claude-opus-5-5': { inputTokens: 10, outputTokens: 80, cacheReadInputTokens: 1000, cacheCreationInputTokens: 100, cacheCreationEphemeral1hInputTokens: 100, webSearchRequests: 3 } } },
    { type: 'user', timestamp: at(60), origin: { kind: 'human' }, message: { content: 'keep going' } },
    say(65, 'done', u(20)),
  ]);
  write(`${dir}/s/subagents/agent-1.jsonl`, [
    { type: 'user', isSidechain: true, timestamp: at(61), message: { content: 'do a part' } },
    say(62, 'sub', { input_tokens: 500, output_tokens: 30 }, { isSidechain: true, message: { id: 'sub', model: 'claude-haiku-5-5-20260901', content: [], usage: { input_tokens: 500, output_tokens: 30 } } }),
  ]);
  write('.claude/projects/C--somewhere-else/x.jsonl', [say(1, 'other', u(9999))]);

  const run = await readRun('claude-code', 'claude-opus-5-5', { id });
  assert.deepEqual(run.prompts.map((p) => p.text), ['build it', 'keep going']);
  assert.equal(run.minutes, 3 + 5);
  assert.equal(run.version, '2.1.358');
  assert.deepEqual(run.mode, ['high effort', 'bypassPermissions permissions']);
  assert.equal(run.closing, 'done');
  const { input, output, cacheWrite, cacheRead, calls, rates, others, note } = run.usage;
  // 80 from the running total (50 of it logged), then 20 after it
  assert.deepEqual({ calls, input, output, cacheWrite, cacheRead }, { calls: 2, input: 12, output: 100, cacheWrite: 200, cacheRead: 2000 });
  assert.deepEqual(rates, { input: 4, cacheWrite: 8, cacheRead: 0.2, output: 20 });
  assert.deepEqual(others.map((o) => [o.model, o.input, o.output]), [['claude-haiku-5-5', 500, 30]]);
  assert.match(note, /3 web searches/);
});

const tokens = (input, cached, output, reasoning = 0) => ({ input_tokens: input, cached_input_tokens: cached, cache_write_input_tokens: 0, output_tokens: output, reasoning_output_tokens: reasoning, total_tokens: input + output });
const count = (n, total, last) => ({ type: 'event_msg', timestamp: at(n), payload: { type: 'token_count', info: { total_token_usage: total, last_token_usage: last } } });

test('codex', async () => {
  const meta = (extra) => ({ type: 'session_meta', timestamp: at(0), payload: { id: 'x', cwd, cli_version: '0.180.0', source: 'cli', ...extra } });
  const turn = { type: 'turn_context', timestamp: at(0), payload: { cwd, model: 'gpt-6.3-astra', effort: 'high', approval_policy: 'never' } };
  const shared = count(2, tokens(1000, 600, 50, 10), tokens(1000, 600, 50, 10));
  write('.codex/sessions/2027/01/05/rollout-2027-01-05-a.jsonl', [
    meta(),
    turn,
    { type: 'event_msg', timestamp: at(0), payload: { type: 'user_message', message: '# Context from my IDE setup:\n\nstuff\n\n## My request for Codex:\nbuild it\n' } },
    { type: 'event_msg', timestamp: at(1), payload: { type: 'token_count', info: null } },
    shared,
    count(3, tokens(1000, 600, 50, 10), tokens(1000, 600, 50, 10)), // a rate limit update
    count(9, tokens(301000, 200600, 150, 10), tokens(300000, 200000, 100)), // long context
    { type: 'event_msg', timestamp: at(12), payload: { type: 'agent_message', message: 'done' } },
  ]);
  write('.codex/sessions/2027/01/05/rollout-2027-01-05-b.jsonl', [
    meta({ id: 'y', source: { subagent: { thread_spawn: {} } } }),
    turn,
    { type: 'event_msg', timestamp: at(4), payload: { type: 'user_message', message: 'a part' } },
    shared, // copied from the parent
    count(5, tokens(3000, 600, 90, 10), tokens(2000, 0, 40)),
  ]);
  write('.codex/sessions/2027/01/05/rollout-2027-01-05-c.jsonl', [meta({ cwd: 'C:\\other' }), turn, count(2, tokens(7, 0, 7), tokens(7, 0, 7))]);

  const run = await readRun('codex-cli', 'gpt-6.3-astra', { id });
  assert.deepEqual(run.prompts.map((p) => p.text), ['build it']);
  assert.equal(run.minutes, 12);
  assert.equal(run.version, '0.180.0');
  assert.deepEqual(run.mode, ['high effort', 'approvals: never']);
  const { calls, input, cacheRead, output, reasoning, others } = run.usage;
  assert.deepEqual({ calls, input, cacheRead, output, reasoning }, { calls: 1, input: 100000, cacheRead: 200000, output: 100, reasoning: undefined });
  assert.deepEqual(others.map((o) => [o.model, o.calls, o.input, o.cacheRead, o.output, o.rates.input]), [['gpt-6.3-astra', 2, 2400, 600, 90, 8]]);
});

test('antigravity', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const varint = (n) => (n < 128 ? [n] : [(n % 128) | 128, ...varint(Math.floor(n / 128))]);
  const num = (field, n) => [...varint(field << 3), ...varint(n)];
  const bytes = (field, b) => [...varint((field << 3) | 2), ...varint(b.length), ...b];
  const generation = (n, input, cached, output, thinking) => {
    const usage = [...num(2, input), ...num(3, output), ...num(5, cached), ...num(9, thinking), ...num(10, output - thinking), ...bytes(11, Buffer.from(`r${n}`))];
    const when = bytes(9, bytes(4, num(1, start / 1000 + n * 60)));
    return Uint8Array.from(bytes(1, [...bytes(4, usage), ...when, ...bytes(19, Buffer.from('gemini-4-neon-high'))]));
  };
  const root = join(home, '.gemini/antigravity');
  mkdirSync(join(root, 'conversations'), { recursive: true });
  for (const [name, input] of [['mine', 1000], ['other', 777777]]) {
    const db = new DatabaseSync(join(root, 'conversations', `${name}.db`));
    db.exec('CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB NOT NULL); CREATE TABLE steps (idx INTEGER PRIMARY KEY, metadata BLOB); CREATE TABLE trajectory_metadata_blob (data BLOB);');
    const add = db.prepare('INSERT INTO gen_metadata VALUES (?, ?)');
    add.run(0, generation(1, input, 5000, 300, 100));
    add.run(1, generation(2, input, 5000, 300, 100));
    db.close();
    write(`.gemini/antigravity/brain/${name}/.system_generated/logs/transcript.jsonl`, [
      { source: 'USER_EXPLICIT', type: 'USER_INPUT', created_at: at(0), content: `<USER_REQUEST>\nbuild ${name}\n</USER_REQUEST>\n<ADDITIONAL_METADATA>x</ADDITIONAL_METADATA>` },
      { source: 'MODEL', type: 'PLANNER_RESPONSE', created_at: at(1), content: '', tool_calls: [{ name: 'run', args: { cwd: name === 'mine' ? cwd : 'C:\\other' } }] },
      { source: 'MODEL', type: 'PLANNER_RESPONSE', created_at: at(20), content: 'done' },
    ]);
  }
  const run = await readRun('antigravity', 'gemini-4-neon', { id });
  assert.deepEqual(run.prompts.map((p) => p.text), ['build mine']);
  assert.equal(run.minutes, 20);
  assert.equal(run.closing, 'done');
  const { input, cacheRead, output, reasoning, others } = run.usage;
  assert.deepEqual({ input, cacheRead, output, reasoning, others }, { input: 2000, cacheRead: 10000, output: 600, reasoning: 200, others: undefined });
});

test('cursor', async () => {
  const row = (n, event) => ({ at: start + n * 60_000, event: { cursor_version: '4.1', model: 'claude-opus-5.5-high', ...event } });
  const stop = { hook_event_name: 'stop', generation_id: 'g1', input_tokens: 5000, cache_read_tokens: 3000, cache_write_tokens: 1000, output_tokens: 70 };
  write('cursor.jsonl', [row(0, { hook_event_name: 'beforeSubmitPrompt', prompt: 'build it' }), row(8, { hook_event_name: 'afterAgentResponse', text: 'done' }), row(9, stop), row(9, stop)]);
  const run = await readRun('cursor', 'claude-opus-5-5', { id, log: join(home, 'cursor.jsonl') });
  assert.equal(run.minutes, 9);
  assert.equal(run.version, '4.1');
  const { input, cacheRead, cacheWrite, output } = run.usage;
  assert.deepEqual({ input, cacheRead, cacheWrite, output }, { input: 1000, cacheRead: 3000, cacheWrite: 1000, output: 70 });

  write('cursor.jsonl', [row(0, { hook_event_name: 'beforeSubmitPrompt', prompt: 'build it' }), row(9, { hook_event_name: 'stop' })]);
  const blind = await readRun('cursor', 'claude-opus-5-5', { id, log: join(home, 'cursor.jsonl') });
  assert.equal(blind.usage, null);
  assert.deepEqual(blind.missing, ['tokens and cost']);
});

test('the wrong model, an unknown price or no session is an error, not a guess', async () => {
  const call = { model: 'claude-haiku-5-5', input: 1, cacheRead: 0, cacheWrite: 0, output: 1 };
  assert.throws(() => bucket([call], 'claude-opus-5-5', prices), /used claude-haiku-5-5, not claude-opus-5-5/);
  assert.throws(() => bucket([{ ...call, model: 'mystery' }], 'mystery', prices), /no list price for mystery/);
  await assert.rejects(readRun('codex-cli', 'gpt-6.3-astra', { id: 'nope' }), /found no codex-cli session/);
});
