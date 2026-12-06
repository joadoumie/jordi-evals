import { useState } from 'react';
import ScorePips from './ScorePips';

export interface RunRow {
  anchor: string;
  model: string;
  harness: string;
  scores: Record<string, number>;
  total: number;
  minutes?: number;
  costUsd?: number;
  interventions?: number;
}

interface Props {
  rubric: { key: string; label: string }[];
  rows: RunRow[];
}

type StatKey = 'total' | 'minutes' | 'costUsd' | 'interventions';
type SortKey = 'run' | StatKey | `score:${string}`;

function value(r: RunRow, k: SortKey): number | string | undefined {
  if (k === 'run') return `${r.model} ${r.harness}`;
  if (k.startsWith('score:')) return r.scores[k.slice('score:'.length)];
  return r[k as StatKey];
}

export default function RunsTable({ rubric, rows }: Props) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'total', dir: -1 });

  const sorted = [...rows].sort((a, b) => {
    const va = value(a, sort.key);
    const vb = value(b, sort.key);
    if (va == null && vb == null) return 0;
    if (va == null) return 1; // blanks always sort last
    if (vb == null) return -1;
    return (va < vb ? -1 : va > vb ? 1 : 0) * sort.dir;
  });

  const click = (key: SortKey) =>
    setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : key === 'run' ? 1 : -1 }));

  const th = (k: SortKey, label: string) => (
    <th key={k} aria-sort={sort.key === k ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
      <button type="button" onClick={() => click(k)}>
        {label}
        {sort.key === k ? (sort.dir === 1 ? ' ↑' : ' ↓') : ''}
      </button>
    </th>
  );

  const bestTotal = Math.max(...rows.map((r) => r.total));

  return (
    <div className="runs-table-wrap">
      <table className="runs-table">
        <thead>
          <tr>
            {th('run', 'model × harness')}
            {rubric.map((c) => th(`score:${c.key}`, c.label))}
            {th('total', 'total')}
            {th('minutes', 'time')}
            {th('costUsd', 'cost')}
            {th('interventions', 'nudges')}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={r.anchor} className={rows.length > 1 && r.total === bestTotal ? 'first' : undefined}>
              <td className="who">
                <a href={`#${r.anchor}`}>{r.model}</a>
                <span className="h">{r.harness}</span>
              </td>
              {rubric.map((c) => (
                <td key={c.key}>
                  <ScorePips value={r.scores[c.key]} label={`${c.label}: ${r.scores[c.key]} of 5`} />
                </td>
              ))}
              <td className="total">{r.total.toFixed(1)}</td>
              <td className="stat">{r.minutes != null ? `${r.minutes}m` : '—'}</td>
              <td className="stat">{r.costUsd != null ? `$${r.costUsd.toFixed(2)}` : '—'}</td>
              <td className="stat">{r.interventions ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
