import { getCollection, getEntry, type CollectionEntry } from 'astro:content';
import { total } from './scores';
import { usageCost, usageErrors } from './usage';
import { url } from './url';

export type Challenge = CollectionEntry<'challenges'>;
export type Run = CollectionEntry<'runs'>;
export type Model = CollectionEntry<'models'>;
export type Harness = CollectionEntry<'harnesses'>;
export type Artifact = Run['data']['artifacts'][number];

export interface RunView {
  entry: Run;
  challenge: Challenge;
  /** "<model>--<harness>", the run's filename and URL segment */
  pair: string;
  model: Model;
  harness: Harness;
  /** mean of rubric scores, 0-10; null until jordi scores it */
  total: number | null;
  /** 1-based position among the challenge's scored runs; null if unscored */
  place: number | null;
  /** the exact words this run got: its own override, else the challenge prompt */
  prompt: string;
  /** human messages after the first prompt */
  nudgeCount: number;
  /** $ at list prices: computed from stats.usage, else the legacy stats.costUsd, else null */
  cost: number | null;
  href: string;
  cover: string | null;
  visuals: Artifact[];
}

export interface ChallengeView {
  entry: Challenge;
  label: string;
  href: string;
  runs: RunView[];
}

export type ScoredRun = RunView & { total: number; place: number };
export const isScored = (r: RunView): r is ScoredRun => r.total != null;

let cache: Promise<ChallengeView[]> | null = null;

/** All challenges with their runs joined, validated, and ranked (newest challenge first). */
export function loadChallenges(): Promise<ChallengeView[]> {
  cache ??= build();
  return cache;
}

export async function loadRuns(): Promise<RunView[]> {
  return (await loadChallenges()).flatMap((c) => c.runs);
}

function coverOf({ data }: Run): string | null {
  if (data.cover) return url(data.cover);
  for (const a of data.artifacts) {
    if ((a.type === 'game' || a.type === 'video') && a.poster) return url(a.poster);
    if (a.type === 'youtube') return `https://i.ytimg.com/vi/${a.id}/hqdefault.jpg`;
    if (a.type === 'image') return url(a.src);
  }
  return null;
}

async function build(): Promise<ChallengeView[]> {
  const [challenges, runs] = await Promise.all([getCollection('challenges'), getCollection('runs')]);
  const errors: string[] = [];

  const views: ChallengeView[] = [];
  for (const c of challenges) {
    const keys = c.data.rubric.map((r) => r.key);
    const mine: Omit<RunView, 'place'>[] = [];

    for (const r of runs.filter((r) => r.data.challenge.id === c.id)) {
      const where = `src/content/runs/${r.id}`;
      const [folder, file] = r.id.split('/');
      const pair = `${r.data.model.id}--${r.data.harness.id}`;

      if (folder !== c.id) errors.push(`${where}: lives in "${folder}/" but says challenge: ${c.id}`);
      if (file !== pair) errors.push(`${where}: filename should be "${pair}.md" to match its model/harness`);

      const scores = r.data.scores;
      const got = scores ? Object.keys(scores).sort() : [];
      const missing = scores ? keys.filter((k) => !(k in scores)) : [];
      const extra = got.filter((k) => !keys.includes(k));
      if (missing.length || extra.length) {
        errors.push(
          `${where}: scores must match the rubric of "${c.id}" (${keys.join(', ')})` +
            (missing.length ? ` · missing: ${missing.join(', ')}` : '') +
            (extra.length ? ` · unknown: ${extra.join(', ')}` : ''),
        );
      }

      const st = r.data.stats;
      if (st.usage) {
        for (const e of usageErrors(st.usage)) errors.push(`${where}: ${e}`);
        if (st.costUsd != null) errors.push(`${where}: cost is computed from stats.usage, so drop stats.costUsd`);
        if (st.outputTokens != null) errors.push(`${where}: output tokens live in stats.usage.output, so drop stats.outputTokens`);
      }

      const model = await getEntry(r.data.model);
      const harness = await getEntry(r.data.harness);
      if (!model) errors.push(`${where}: unknown model "${r.data.model.id}" (add it to src/content/models.yaml)`);
      if (!harness) errors.push(`${where}: unknown harness "${r.data.harness.id}" (add it to src/content/harnesses.yaml)`);
      if (!model || !harness) continue;

      mine.push({
        entry: r,
        challenge: c,
        pair,
        model,
        harness,
        total: scores ? total(scores, keys) : null,
        prompt: (r.data.prompt ?? c.data.prompt).trim(),
        nudgeCount: st.interventions ?? r.data.nudges.length,
        cost: st.usage ? usageCost(st.usage) : (st.costUsd ?? null),
        href: url(`/runs/${c.id}/${pair}/`),
        cover: coverOf(r),
        visuals: r.data.artifacts.filter((a) => ['game', 'video', 'youtube', 'image'].includes(a.type)),
      });
    }

    // scored runs first, best first; unscored after, newest first
    mine.sort(
      (a, b) =>
        (b.total ?? -1) - (a.total ?? -1) ||
        b.entry.data.date.getTime() - a.entry.data.date.getTime() ||
        a.pair.localeCompare(b.pair),
    );
    let place = 0;
    views.push({
      entry: c,
      label: c.data.short ?? c.data.title,
      href: url(`/challenges/${c.id}/`),
      runs: mine.map((r) => ({ ...r, place: r.total == null ? null : ++place })),
    });
  }

  if (errors.length) throw new Error(`jordi-evals content errors:\n  - ${errors.join('\n  - ')}`);

  return views.sort(
    (a, b) => b.entry.data.date.getTime() - a.entry.data.date.getTime() || a.entry.id.localeCompare(b.entry.id),
  );
}
