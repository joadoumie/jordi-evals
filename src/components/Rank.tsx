export interface RankRow {
  key: string;
  href: string;
  model: string;
  harness: string;
  value: number;
  /** e.g. "1 of 3" when a pair hasn't run every challenge */
  note?: string;
  cover?: { src: string; kind: 'play' | 'watch' | 'view' } | null;
  /** what the featured card shows for this row */
  feature: { href: string; summary: string };
}

interface Props {
  rows: RankRow[];
  max?: number;
  /** index of the highlighted row (hover/focus); defaults to first place */
  picked?: number;
  onPick?: (i: number) => void;
}

/** Ranked rows: thumbnail, model · harness, bar, score. First place is drawn in gold. */
export default function Rank({ rows, max = 10, picked = 0, onPick }: Props) {
  if (!rows.length) return <div className="rank"><p className="empty meta">no scores yet.</p></div>;
  return (
    <ol className="rank" role="list" onMouseLeave={() => onPick?.(0)}>
      {rows.map((r, i) => (
        <li key={r.key}>
          <a
            className={'r' + (i === 0 ? ' lead' : '') + (i === picked ? ' on' : '')}
            href={r.href}
            onMouseEnter={() => onPick?.(i)}
            onFocus={() => onPick?.(i)}
          >
            <span className="thumb" aria-hidden="true">
              {r.cover ? <img src={r.cover.src} alt="" loading="lazy" /> : <span className="none">—</span>}
            </span>
            <span className="mid">
              <span className="who">
                {r.model}
                <span className="h">{r.harness}</span>
                {r.note && <span className="note">{r.note}</span>}
              </span>
              <span className="track">
                <i style={{ width: `${(r.value / max) * 100}%`, ['--i' as string]: i }} />
              </span>
            </span>
            <span className="v">{r.value.toFixed(2)}</span>
          </a>
        </li>
      ))}
    </ol>
  );
}
