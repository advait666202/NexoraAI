import type { YearPercentiles } from "@/lib/api/types";
import { formatAmount } from "@/lib/format";
import styles from "../report.module.css";

const W = 760;
const H = 320;
const PAD = { left: 84, right: 20, top: 18, bottom: 36 };
const STEPS = [50_000, 100_000, 250_000, 500_000, 1_000_000, 2_000_000, 2_500_000, 5_000_000, 10_000_000, 25_000_000, 50_000_000];

/** A round value axis with at most five intervals. Drawing geometry only. */
function valueAxis(top: number) {
  const step = STEPS.find((candidate) => Math.ceil(top / candidate) <= 5) ?? Math.ceil(top / 5 / 1e7) * 1e7;
  const max = Math.max(step, Math.ceil(top / step) * step);
  return { max, ticks: Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step) };
}

/**
 * The spread of simulated outcomes by year, in today's money, exactly as the engine returned
 * them (MonteCarloResult.percentiles_by_year). The light band holds 80% of paths (10th to 90th
 * percentile), the dark band the middle half, the line the median; the dashed line is the goal.
 * The same numbers are in the table below the chart.
 */
export function OutcomeFan({ rows, goal }: { rows: YearPercentiles[]; goal: number }) {
  if (rows.length < 2) return null;
  const lastYear = rows[rows.length - 1].year || 1;
  const { max, ticks } = valueAxis(Math.max(goal, ...rows.map((row) => row.p90)));
  const x = (year: number) => PAD.left + (year / lastYear) * (W - PAD.left - PAD.right);
  const y = (value: number) => H - PAD.bottom - (value / max) * (H - PAD.top - PAD.bottom);
  const line = (key: keyof YearPercentiles) => rows.map((row) => `${x(row.year)},${y(row[key])}`).join(" L");
  const band = (upper: keyof YearPercentiles, lower: keyof YearPercentiles) =>
    `M${line(upper)} L${[...rows]
      .reverse()
      .map((row) => `${x(row.year)},${y(row[lower])}`)
      .join(" L")} Z`;
  const midYear = rows[Math.floor(rows.length / 2)].year;

  return (
    <figure className={styles.fan}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby="fan-title fan-desc" className={styles.fanSvg}>
        <title id="fan-title">Simulated value by year, in today&apos;s money</title>
        <desc id="fan-desc">
          The light band holds 80 percent of simulated paths, the dark band the middle half, and the line
          the median. The dashed line is the goal of {formatAmount(goal)} AED. Exact values are in the table
          below.
        </desc>
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(tick)} y2={y(tick)} className={styles.gridLine} />
            <text x={PAD.left - 10} y={y(tick)} className={styles.axisLabel} textAnchor="end" dominantBaseline="middle">
              {formatAmount(tick)}
            </text>
          </g>
        ))}
        {[rows[0].year, midYear, lastYear].map((year) => (
          <text key={year} x={x(year)} y={H - 10} className={styles.axisLabel} textAnchor="middle">
            Year {year}
          </text>
        ))}
        <path d={band("p90", "p10")} className={styles.bandOuter} />
        <path d={band("p75", "p25")} className={styles.bandInner} />
        <path d={`M${line("p50")}`} className={styles.median} pathLength={1} />
        <line x1={PAD.left} x2={W - PAD.right} y1={y(goal)} y2={y(goal)} className={styles.goalLine} />
        <text x={W - PAD.right} y={y(goal) - 8} className={styles.goalText} textAnchor="end">
          Goal {formatAmount(goal)}
        </text>
      </svg>
      <figcaption className={styles.fanCaption}>
        <span className={styles.keyOuter} aria-hidden="true" /> 10th to 90th percentile
        <span className={styles.keyInner} aria-hidden="true" /> 25th to 75th
        <span className={styles.keyMedian} aria-hidden="true" /> Median
      </figcaption>
    </figure>
  );
}
