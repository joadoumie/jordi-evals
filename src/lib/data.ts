import { getCollection, getEntry, type CollectionEntry } from 'astro:content';
import { mean, total } from './scores';

export type Challenge = CollectionEntry<'challenges'>;
export type Run = CollectionEntry<'runs'>;
export type Model = CollectionEntry<'models'>;
export type Harness = CollectionEntry<'harnesses'>;

export interface RunView {
  entry: Run;
  /** anchor on the challenge page, e.g. "claude-opus-5-5--claude-code" */
  anchor: string;
  model: Model;
  harness: Harness;
  total: number;
}

export interface ChallengeView {
  entry: Challenge;
  runs: RunView[];
  best: RunView | null;
}

let cache: Promise<ChallengeView[]> | null = null;

/** All challenges with their runs joined, validated, and sorted (newest first). */
export function loadChallenges(): Promise<ChallengeView[]> {
  cache ??= build();
  return cache;
}

async function build(): Promise<ChallengeView[]> {
  const [challenges, runs] = await Promise.all([getCollection('challenges'), getCollection('runs')]);
  const errors: string[] = [];

  const views: ChallengeView[] = [];
  for (const c of challenges) {
    const keys = c.data.rubric.map((r) => r.key);
    const mine: RunView[] = [];

    for (const r of runs.filter((r) => r.data.challenge.id === c.id)) {
      const where = `src/content/runs/${r.id}`;
      const [folder, file] = r.id.split('/');
      const anchor = `${r.data.model.id}--${r.data.harness.id}`;

      if (folder !== c.id) errors.push(`${where}: lives in "${folder}/" but says challenge: ${c.id}`);
      if (file !== anchor) errors.push(`${where}: filename should be "${anchor}.md" to match its model/harness`);

      const got = Object.keys(r.data.scores).sort();
      const missing = keys.filter((k) => !(k in r.data.scores));
      const extra = got.filter((k) => !keys.includes(k));
      if (missing.length || extra.length) {
        errors.push(
          `${where}: scores must match the rubric of "${c.id}" (${keys.join(', ')})` +
            (missing.length ? ` · missing: ${missing.join(', ')}` : '') +
            (extra.length ? ` · unknown: ${extra.join(', ')}` : ''),
        );
      }

      const model = await getEntry(r.data.model);
      const harness = await getEntry(r.data.harness);
      if (!model) errors.push(`${where}: unknown model "${r.data.model.id}" (add it to src/content/models.yaml)`);
      if (!harness) errors.push(`${where}: unknown harness "${r.data.harness.id}" (add it to src/content/harnesses.yaml)`);
      if (!model || !harness) continue;

      mine.push({ entry: r, anchor, model, harness, total: total(r.data.scores, keys) });
    }

    mine.sort((a, b) => b.total - a.total || a.anchor.localeCompare(b.anchor));
    views.push({ entry: c, runs: mine, best: mine[0] ?? null });
  }

  // Runs pointing at a challenge that doesn't exist are caught by reference() already.
  if (errors.length) throw new Error(`jordi-evals content errors:\n  - ${errors.join('\n  - ')}`);

  return views.sort(
    (a, b) => b.entry.data.date.getTime() - a.entry.data.date.getTime() || a.entry.id.localeCompare(b.entry.id),
  );
}

export interface MatrixCell {
  mean: number;
  runs: { challenge: Challenge; run: RunView }[];
}

/** Model × harness grid. Only models/harnesses that have at least one run appear. */
export async function loadMatrix() {
  const views = await loadChallenges();
  const all = views.flatMap((v) => v.runs.map((run) => ({ challenge: v.entry, run })));

  const models = uniq(all.map((x) => x.run.model), (m) => m.id);
  const harnesses = uniq(all.map((x) => x.run.harness), (h) => h.id);

  const cells = new Map<string, MatrixCell>();
  for (const m of models) {
    for (const h of harnesses) {
      const hits = all.filter((x) => x.run.model.id === m.id && x.run.harness.id === h.id);
      if (hits.length) cells.set(`${m.id}|${h.id}`, { mean: mean(hits.map((x) => x.run.total))!, runs: hits });
    }
  }
  return { models, harnesses, cells };
}

function uniq<T>(xs: T[], key: (x: T) => string): T[] {
  const seen = new Map<string, T>();
  for (const x of xs) if (!seen.has(key(x))) seen.set(key(x), x);
  return [...seen.values()].sort((a, b) => key(a).localeCompare(key(b)));
}
