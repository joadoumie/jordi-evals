import type { CollectionEntry } from 'astro:content';

export type Usage = NonNullable<CollectionEntry<'runs'>['data']['stats']['usage']>;

export interface UsageLine {
  k: 'input' | 'cache writes' | 'cache reads' | 'output';
  tokens: number;
  /** $ per million tokens */
  rate: number | undefined;
  usd: number;
}

const usd = (tokens: number, rate = 0) => (tokens * rate) / 1e6;

type ModelUsage = Omit<Usage, 'others'>;

/** One line per billed token class, in billing order. The main model only. */
export function usageLines(u: ModelUsage): UsageLine[] {
  const lines: UsageLine[] = [
    { k: 'input', tokens: u.input, rate: u.rates.input, usd: usd(u.input, u.rates.input) },
    { k: 'cache writes', tokens: u.cacheWrite, rate: u.rates.cacheWrite, usd: usd(u.cacheWrite, u.rates.cacheWrite) },
    { k: 'cache reads', tokens: u.cacheRead, rate: u.rates.cacheRead, usd: usd(u.cacheRead, u.rates.cacheRead) },
    { k: 'output', tokens: u.output, rate: u.rates.output, usd: usd(u.output, u.rates.output) },
  ];
  // a harness with no cache-write charge (e.g. implicit caching) has no line for it
  return lines.filter((l) => l.k !== 'cache writes' || l.tokens > 0 || l.rate != null);
}

const tokens = (u: ModelUsage) => u.input + u.cacheWrite + u.cacheRead + u.output;
const cost = (u: ModelUsage) => usageLines(u).reduce((a, l) => a + l.usd, 0);

/** One line per other model the harness called. */
export const otherLines = (u: Usage) => u.others.map((o) => ({ k: o.model, tokens: tokens(o), usd: cost(o) }));

export const usageTokens = (u: Usage) => [u, ...u.others].reduce((a, m) => a + tokens(m), 0);
export const usageCost = (u: Usage) => [u, ...u.others].reduce((a, m) => a + cost(m), 0);

/** Problems with a usage block that the schema alone can't catch. */
export function usageErrors(u: Usage): string[] {
  const e: string[] = [];
  for (const m of [u, ...u.others]) {
    if (m.cacheWrite > 0 && m.rates.cacheWrite == null) e.push('usage.cacheWrite is set but rates.cacheWrite is missing');
    if (m.cacheRead > 0 && m.rates.cacheRead == null) e.push('usage.cacheRead is set but rates.cacheRead is missing');
    if (m.reasoning != null && m.reasoning > m.output) e.push('usage.reasoning is part of output, so it cannot exceed it');
  }
  return e;
}
