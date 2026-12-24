import { defineCollection, reference } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { z } from 'astro/zod';

export const CATEGORIES = ['game', 'code', 'writing', 'blender', 'print', 'other'] as const;
export const STATUSES = ['planned', 'running', 'done'] as const;

const models = defineCollection({
  loader: file('src/content/models.yaml'),
  schema: z.object({
    name: z.string(),
    vendor: z.string(),
    version: z.string().optional(),
    example: z.boolean().default(false),
  }),
});

const harnesses = defineCollection({
  loader: file('src/content/harnesses.yaml'),
  schema: z.object({
    name: z.string(),
    vendor: z.string().optional(),
    version: z.string().optional(),
    url: z.url().optional(),
    example: z.boolean().default(false),
  }),
});

const challenges = defineCollection({
  loader: glob({ pattern: '*.{md,mdx}', base: './src/content/challenges' }),
  schema: z.object({
    title: z.string(),
    // Short task label for the homepage and rankings selector.
    short: z.string().optional(),
    summary: z.string(),
    // Optional homepage artwork. Center and visible width are percentages of the source.
    teaser: z.string().optional(),
    artwork: z.object({
      src: z.string(),
      x: z.number().min(0).max(100),
      y: z.number().min(0).max(100),
      width: z.number().positive().max(100),
    }).optional(),
    category: z.enum(CATEGORIES),
    status: z.enum(STATUSES),
    date: z.coerce.date(),
    // The exact prompt every run receives, verbatim.
    prompt: z.string(),
    rubric: z
      .array(
        z.object({
          key: z.string().regex(/^[a-z0-9-]+$/, 'rubric keys are lowercase kebab-case'),
          label: z.string(),
          desc: z.string(),
        }),
      )
      .min(1),
    tags: z.array(z.string()).default([]),
    example: z.boolean().default(false),
  }),
});

const artifact = z.discriminatedUnion('type', [
  z.object({ type: z.literal('video'), src: z.string(), poster: z.string().optional(), caption: z.string().optional() }),
  z.object({ type: z.literal('youtube'), id: z.string(), caption: z.string().optional() }),
  z.object({ type: z.literal('image'), src: z.string(), alt: z.string(), caption: z.string().optional() }),
  z.object({ type: z.literal('game'), src: z.string(), poster: z.string().optional(), caption: z.string().optional(), aspect: z.string().default('16 / 9') }),
  z.object({ type: z.literal('repo'), href: z.url(), caption: z.string().optional() }),
  z.object({ type: z.literal('link'), href: z.string(), label: z.string(), caption: z.string().optional() }),
  z.object({ type: z.literal('model3d'), src: z.string(), caption: z.string().optional() }),
]);

const tokens = z.number().int().nonnegative();
const usd = z.number().nonnegative();

// Every token class one model was billed for, summed across all its API calls.
const modelUsage = z.object({
  // API requests / model responses in the run
  calls: tokens.optional(),
  // uncached input tokens
  input: tokens,
  // tokens written to the prompt cache
  cacheWrite: tokens.default(0),
  // tokens read back from the cache (a.k.a. cached input)
  cacheRead: tokens.default(0),
  // all output tokens, reasoning included
  output: tokens,
  // the reasoning / thinking part of output, if the log splits it out
  reasoning: tokens.optional(),
  // $ per million tokens, the list prices the cost is computed at
  rates: z.object({ input: usd, cacheWrite: usd.optional(), cacheRead: usd.optional(), output: usd }),
});

const usage = modelUsage.extend({
  // other models the harness called on its own (a small one for subagents, say), and
  // long-context calls of the same model that are billed at a higher rate
  others: z.array(modelUsage.extend({ model: z.string() })).default([]),
  // where the rates came from
  ratesSource: z.url().optional(),
  // what's left out or approximated, e.g. a subagent or an unlogged compaction
  note: z.string().optional(),
});

const runs = defineCollection({
  // src/content/runs/<challenge>/<model>--<harness>.md
  loader: glob({
    pattern: '**/*.{md,mdx}',
    base: './src/content/runs',
    // Keep version dots in model IDs like gpt-6.3-astra.
    generateId: ({ entry }) => entry.replace(/\.mdx?$/, ''),
  }),
  schema: z.object({
    challenge: reference('challenges'),
    model: reference('models'),
    harness: reference('harnesses'),
    date: z.coerce.date(),

    // --- the setup, shown verbatim on the run page ---
    harnessVersion: z.string().optional(),
    // how it was driven, e.g. "/loop, self-paced" or "plan mode, then auto-accept"
    mode: z.string().optional(),
    // only if this run got different words than the challenge prompt
    prompt: z.string().optional(),
    // every human message after the first prompt, verbatim. length = nudges.
    nudges: z.array(z.object({ text: z.string(), note: z.string().optional() })).default([]),
    // what the environment looked like before the prompt went in
    startingPoint: z.string().optional(),

    // --- the verdict, jordi's ---
    // One 0-10 score per rubric key (checked in src/lib/data.ts). Leave out
    // until scored: the run shows as "awaiting score" and stays off the board.
    scores: z.record(z.string(), z.number().min(0).max(10)).optional(),
    verdict: z.string().optional(),
    // 16:9 thumbnail for the scoreboard and gallery. Defaults to the first
    // image / video poster / game poster / youtube thumbnail in artifacts.
    cover: z.string().optional(),
    stats: z
      .object({
        minutes: z.number().nonnegative().optional(),
        interventions: z.number().int().nonnegative().optional(),
        // The full token breakdown from the run's log. Record it for every run;
        // the cost is computed from it (src/lib/usage.ts), never stored.
        usage: usage.optional(),
        // Only for older runs whose log is gone. Not allowed alongside usage.
        costUsd: z.number().nonnegative().optional(),
        outputTokens: z.number().int().nonnegative().optional(),
      })
      .default({}),
    artifacts: z.array(artifact).default([]),
  }),
});

export const collections = { models, harnesses, challenges, runs };
