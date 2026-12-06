import { useEffect, useState } from 'react';
import Rank, { type RankRow } from './Rank';

export interface Tab {
  id: string;
  label: string;
  rows: RankRow[];
}

interface Props {
  premise: string;
  premiseMuted: string;
  tabs: Tab[];
}

const BADGE = { play: 'play', watch: 'watch', view: 'view' } as const;

function excerpt(s: string, n = 180) {
  const flat = s.replace(/\s+/g, ' ').trim();
  return flat.length > n ? flat.slice(0, n).replace(/\s+\S*$/, '') + '…' : flat;
}

export default function Scoreboard({ premise, premiseMuted, tabs }: Props) {
  const [tab, setTab] = useState(tabs[0]?.id);
  const [picked, setPicked] = useState(0);

  // ?test=<challenge> deep-links a tab
  useEffect(() => {
    const want = new URLSearchParams(location.search).get('test');
    if (want && tabs.some((t) => t.id === want)) setTab(want);
  }, []);

  function choose(id: string) {
    setTab(id);
    setPicked(0);
    const u = new URL(location.href);
    if (id === tabs[0].id) u.searchParams.delete('test');
    else u.searchParams.set('test', id);
    history.replaceState(null, '', u);
  }

  const current = tabs.find((t) => t.id === tab) ?? tabs[0];
  const row = current?.rows[picked] ?? current?.rows[0];
  const lead = picked === 0 && row?.value != null;

  return (
    <>
      <div className="intro">
        <p className="premise">
          {premise} <span>{premiseMuted}</span>
        </p>
        {tabs.length > 1 && (
          <div className="seg" role="group" aria-label="pick a test">
            {tabs.map((t) => (
              <button key={t.id} type="button" aria-pressed={t.id === current.id} onClick={() => choose(t.id)}>
                {t.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="board">
        {/* key forces the bars to re-run their fill animation on tab change */}
        <Rank key={current?.id} rows={current?.rows ?? []} picked={picked} onPick={setPicked} />

        {row && (
          <aside className="feature" aria-live="polite">
            <a className="media" href={row.feature.href}>
              {row.cover ? <img src={row.cover.src} alt="" /> : <span className="empty">no picture</span>}
              {row.cover && <span className={`badge ${row.cover.kind}`}>{BADGE[row.cover.kind]}</span>}
            </a>
            <div className="who">
              {row.model}
              <span className="h">{row.harness}</span>
              <span className={'v' + (lead ? ' lead' : '')}>{row.value != null ? row.value.toFixed(2) : ''}</span>
            </div>
            <p className="sum">{row.feature.summary}</p>
            <a className="fprompt" href={`${row.feature.href}#setup`}>
              <span className="meta">prompt</span>
              <span className="text">{excerpt(row.feature.prompt)}</span>
            </a>
          </aside>
        )}
      </div>
    </>
  );
}
