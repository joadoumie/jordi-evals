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
    // short label for the scoreboard's test selector; falls back to title
    short: z.string().optional(),
    summary: z.string(),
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
        costUsd: z.number().nonnegative().optional(),
        tokens: z.number().int().nonnegative().optional(),
        interventions: z.number().int().nonnegative().optional(),
        outputTokens: z.number().int().nonnegative().optional(),
      })
      .default({}),
    artifacts: z.array(artifact).default([]),
  }),
});

export const collections = { models, harnesses, challenges, runs };
