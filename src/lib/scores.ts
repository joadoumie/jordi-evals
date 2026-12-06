export type Scores = Record<string, number>;

export const MAX = 10;

export function mean(xs: number[]): number | null {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}

/** A run's total: the plain mean of its rubric scores, on the same 0-10 scale. */
export function total(scores: Scores, rubricKeys: string[]): number {
  return mean(rubricKeys.map((k) => scores[k] ?? 0)) ?? 0;
}

export function fmt(n: number | null | undefined, digits = 2): string {
  return n == null ? '—' : n.toFixed(digits);
}

export function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export function day(d: Date): string {
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}
