interface Props { value: number; label?: string }

/** Five little keycaps. Rendered statically from Astro and inside React islands. */
export default function ScorePips({ value, label }: Props) {
  return (
    <span className="pips" role="img" aria-label={label ?? `${value} out of 5`}>
      {[0, 1, 2, 3, 4].map((i) => {
        const cls = value >= i + 1 ? 'pip on' : value >= i + 0.5 ? 'pip half' : 'pip';
        return <span key={i} className={cls} />;
      })}
    </span>
  );
}
