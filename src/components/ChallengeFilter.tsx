import { useEffect, useState } from 'react';

export interface ChallengeRow {
  slug: string;
  href: string;
  hash: string;
  title: string;
  summary: string;
  category: string;
  status: 'planned' | 'running' | 'done';
  runs: number;
  best: { total: string; who: string } | null;
  example: boolean;
}

interface Props {
  rows: ChallengeRow[];
  categories: string[];
}

const GLYPH = { done: '●', running: '◐', planned: '○' } as const;

export default function ChallengeFilter({ rows, categories }: Props) {
  const [cat, setCat] = useState<string>('all');

  function choose(next: string) {
    setCat(next);
    const u = new URL(location.href);
    if (next === 'all') u.searchParams.delete('cat');
    else u.searchParams.set('cat', next);
    history.replaceState(null, '', u);
  }

  // Pick up ?cat= on load, and let the hero's category tiles drive the filter
  // without a page reload.
  useEffect(() => {
    const initial = new URLSearchParams(location.search).get('cat');
    if (initial && categories.includes(initial)) setCat(initial);

    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[data-cat]');
      if (!a) return;
      e.preventDefault();
      choose(a.getAttribute('data-cat')!);
      document.getElementById('challenges')?.scrollIntoView({ behavior: 'smooth' });
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);

  const count = (c: string) => rows.filter((r) => r.category === c).length;
  const shown = cat === 'all' ? rows : rows.filter((r) => r.category === cat);

  return (
    <div>
      <div className="chips" role="group" aria-label="filter by category">
        <button className="chip" aria-pressed={cat === 'all'} onClick={() => choose('all')}>
          all<span className="n">{rows.length}</span>
        </button>
        {categories.map((c) => (
          <button key={c} className="chip" aria-pressed={cat === c} disabled={!count(c)} onClick={() => choose(c)}>
            {c}
            <span className="n">{count(c)}</span>
          </button>
        ))}
      </div>

      <div className="gitlog">
        {shown.length === 0 && <div className="empty">nothing here yet. working on it.</div>}
        {shown.map((r) => (
          <a key={r.slug} className="commit" href={r.href}>
            <span className={`glyph ${r.status}`} title={r.status}>
              {GLYPH[r.status]}
            </span>
            <span className="hash">{r.hash}</span>
            <span className="body">
              <span className="title">{r.title}</span>
              <span className="desc">{r.summary}</span>
            </span>
            <span className="meta">
              {r.example && <span className="tag example">example</span>}
              <span className="tag">{r.category}</span>
              <span>
                {r.runs} run{r.runs === 1 ? '' : 's'}
              </span>
              {r.best && (
                <span className="best" title={`best: ${r.best.who}`}>
                  best <b>{r.best.total}</b>
                </span>
              )}
              <span className="arrow">→</span>
            </span>
          </a>
        ))}
      </div>
    </div>
  );
}
