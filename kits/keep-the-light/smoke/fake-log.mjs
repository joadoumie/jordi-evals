// Stands in for a Claude Code session, so `npm run kit collect` can be tested without a model.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const run = process.argv[2];
const source = readFileSync(new URL('../../../src/content/challenges/keep-the-light.mdx', import.meta.url), 'utf8').split(/\r?\n/);
const from = source.indexOf('prompt: |') + 1;
const prompt = source.slice(from, source.indexOf('rubric:')).map((l) => l.slice(2)).join('\n').trim();
const dir = join(process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude'), 'projects', run.replace(/[^a-zA-Z0-9]/g, '-'));
const at = (minutes) => new Date(Date.now() + minutes * 60_000).toISOString();
const human = (n, content) => ({ type: 'user', timestamp: at(n), origin: { kind: 'human' }, permissionMode: 'bypassPermissions', message: { content } });
const reply = (n, id, text) => ({
  type: 'assistant', timestamp: at(n), sessionId: 's', version: '0.0.0-smoke', effort: 'high',
  message: { id, model: 'claude-opus-5-5', content: [{ type: 'text', text }], usage: { input_tokens: 100, cache_creation_input_tokens: 50000, cache_read_input_tokens: 900000, output_tokens: 20000, cache_creation: { ephemeral_1h_input_tokens: 50000 } } },
});
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 's.jsonl'), [human(0, prompt), reply(42, 'a', 'stopped early'), human(50, 'keep going'), reply(60, 'b', 'built a cylinder.\n\n- "quotes": fine\n- ---\n- <b>html</b> & {braces}')].map((r) => JSON.stringify(r)).join('\n'));
