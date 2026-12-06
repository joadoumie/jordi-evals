export type Scores = Record<string, number>;

export function mean(xs: number[]): number | null {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}

/** A run's total: the plain mean of its rubric scores, on the same 0-5 scale. */
export function total(scores: Scores, rubricKeys: string[]): number {
  return mean(rubricKeys.map((k) => scores[k] ?? 0)) ?? 0;
}

export function fmt(n: number | null | undefined, digits = 1): string {
  return n == null ? '—' : n.toFixed(digits);
}

/** Short fake commit hash so challenge rows read like `git log`. Stable per slug. */
export function shortHash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0').slice(0, 7);
}
