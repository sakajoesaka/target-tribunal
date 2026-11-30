/**
 * Renders a pixel-art bitmap written as text.
 *
 * One string per row, one character per pixel, looked up in a palette; any
 * character missing from the palette is transparent. `crispEdges` keeps the
 * pixels square at any scale, which a rotated CSS box cannot do — it gives
 * anti-aliased diagonals, and that is what made the first gavel look wrong.
 *
 * Horizontal runs of one colour become a single <rect>, so a 24x24 sprite is
 * a few dozen rects rather than 576.
 */
export function Bitmap({
  rows,
  palette,
  px = 1,
  style,
  className,
}: {
  rows: readonly string[];
  palette: Record<string, string>;
  /** Rendered size of one pixel. */
  px?: number;
  style?: React.CSSProperties;
  className?: string;
}) {
  const h = rows.length;
  const w = rows[0]?.length ?? 0;
  const rects: React.ReactElement[] = [];

  rows.forEach((row, y) => {
    let x = 0;
    while (x < w) {
      const ch = row[x];
      const fill = palette[ch];
      if (!fill) {
        x += 1;
        continue;
      }
      let run = 1;
      while (x + run < w && row[x + run] === ch) run += 1;
      rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={run} height={1} fill={fill} />);
      x += run;
    }
  });

  return (
    <svg
      width={w * px}
      height={h * px}
      viewBox={`0 0 ${w} ${h}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
      className={className}
      style={{ display: "block", flex: "none", ...style }}
    >
      {rects}
    </svg>
  );
}
