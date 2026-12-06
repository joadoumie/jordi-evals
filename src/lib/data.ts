import { getCollection, getEntry, type CollectionEntry } from 'astro:content';
import { mean, total } from './scores';
import { url } from './url';

export type Challenge = CollectionEntry<'challenges'>;
export type Run = CollectionEntry<'runs'>;
export type Model = CollectionEntry<'models'>;
export type Harness = CollectionEntry<'harnesses'>;
export type Artifact = Run['data']['artifacts'][number];

export interface Cover {
  src: string;
  /** what clicking through gets you, shown as the badge on the thumbnail */
  kind: 'play' | 'watch' | 'view';
}

export interface RunView {
  entry: Run;
  challenge: Challenge;
  /** "<model>--<harness>", the run's filename and URL segment */
  pair: string;
  model: Model;
  harness: Harness;
  /** mean of rubric scores, 0-10 */
  total: number;
  /** 1-based position within its challenge */
  place: number;
  href: string;
  cover: Cover | null;
}

export interface ChallengeView {
  entry: Challenge;
  label: string;
  href: string;
  runs: RunView[];
}

export interface PairView {
  pair: string;
  model: Model;
  harness: Harness;
  runs: RunView[];
  /** mean of this pair's run totals across the challenges it ran */
  total: number;
  best: RunView;
}

let cache: Promise<ChallengeView[]> | null = null;

/** All challenges with their runs joined, validated, and ranked (newest challenge first). */
export function loadChallenges(): Promise<ChallengeView[]> {
  cache ??= build();
  return cache;
}

export async function loadRuns(): Promise<RunView[]> {
  return (await loadChallenges()).flatMap((c) => c.runs);
}

/** Overall ranking: one row per model × harness pair. */
export async function loadPairs(): Promise<PairView[]> {
  const byPair = new Map<string, RunView[]>();
  for (const r of await loadRuns()) byPair.set(r.pair, [...(byPair.get(r.pair) ?? []), r]);
  return [...byPair.entries()]
    .map(([pair, runs]) => {
      const best = [...runs].sort((a, b) => b.total - a.total)[0];
      return { pair, model: best.model, harness: best.harness, runs, best, total: mean(runs.map((r) => r.total))! };
    })
    .sort((a, b) => b.total - a.total || a.pair.localeCompare(b.pair));
}

export function coverOf(r: Run): Cover | null {
  const d = r.data;
  const kindFromArtifacts: Cover['kind'] = d.artifacts.some((a) => a.type === 'game')
    ? 'play'
    : d.artifacts.some((a) => a.type === 'video' || a.type === 'youtube')
      ? 'watch'
      : 'view';
  if (d.cover) return { src: url(d.cover), kind: kindFromArtifacts };
  for (const a of d.artifacts) {
    if (a.type === 'game' && a.poster) return { src: url(a.poster), kind: 'play' };
    if (a.type === 'video' && a.poster) return { src: url(a.poster), kind: 'watch' };
    if (a.type === 'youtube') return { src: `https://i.ytimg.com/vi/${a.id}/hqdefault.jpg`, kind: 'watch' };
    if (a.type === 'image') return { src: url(a.src), kind: 'view' };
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

      mine.push({
        entry: r,
        challenge: c,
        pair,
        model,
        harness,
        total: total(r.data.scores, keys),
        href: url(`/runs/${c.id}/${pair}/`),
        cover: coverOf(r),
      });
    }

    mine.sort((a, b) => b.total - a.total || a.pair.localeCompare(b.pair));
    views.push({
      entry: c,
      label: c.data.short ?? c.data.title,
      href: url(`/challenges/${c.id}/`),
      runs: mine.map((r, i) => ({ ...r, place: i + 1 })),
    });
  }

  if (errors.length) throw new Error(`jordi-evals content errors:\n  - ${errors.join('\n  - ')}`);

  return views.sort(
    (a, b) => b.entry.data.date.getTime() - a.entry.data.date.getTime() || a.entry.id.localeCompare(b.entry.id),
  );
}
