import { color as c } from "./color.js";
import type { Comparison, Stats, Verdict } from "./stats.js";

const ms = (n: number) => `${n.toFixed(1)}ms`;
const pct = (d: number) => `${d >= 0 ? "+" : ""}${(d * 100).toFixed(1)}%`;

const VERDICT_STYLE: Record<Verdict, (s: string) => string> = {
  regression: (s) => c.red(s),
  improvement: (s) => c.green(s),
  stable: (s) => c.gray(s),
  new: (s) => c.cyan(s),
};

const VERDICT_LABEL: Record<Verdict, string> = {
  regression: "REGRESSION",
  improvement: "improvement",
  stable: "stable",
  new: "new baseline",
};

/** A machine-readable snapshot of a benchmark result, emitted by `--json`. */
export interface JsonResult {
  name: string;
  /** Timing statistics for this run, all in milliseconds. */
  timings: {
    n: number;
    median: number;
    mean: number;
    min: number;
    stddev: number;
    samples: number[];
  };
  /** Baseline comparison, or null when there was no prior baseline. */
  comparison: {
    verdict: Verdict;
    deltaPct: number;
    baselineMedian: number;
    currentMedian: number;
    threshold: number;
  } | null;
  /** The regression verdict; `new` when a baseline was just created. */
  verdict: Verdict;
  /** Whether this run will exit non-zero (a regression, unless --no-fail). */
  regression: boolean;
  /** Whether this run created/updated the on-disk baseline. */
  baselineSaved: boolean;
}

/** Build the `--json` payload for a benchmark result. Pure, so it's testable. */
export function buildJsonResult(
  name: string,
  stats: Stats,
  cmp: Comparison | null,
  baselineSaved: boolean,
): JsonResult {
  const verdict: Verdict = cmp ? cmp.verdict : "new";
  return {
    name,
    timings: {
      n: stats.n,
      median: stats.median,
      mean: stats.mean,
      min: stats.min,
      stddev: stats.stddev,
      samples: stats.samples,
    },
    comparison: cmp
      ? {
          verdict: cmp.verdict,
          deltaPct: cmp.deltaPct,
          baselineMedian: cmp.baselineMedian,
          currentMedian: cmp.currentMedian,
          threshold: cmp.threshold,
        }
      : null,
    verdict,
    regression: verdict === "regression",
    baselineSaved,
  };
}

/** Render a single benchmark result for the terminal. */
export function renderResult(name: string, stats: Stats, cmp: Comparison | null): string {
  const lines: string[] = [];
  lines.push("");
  lines.push(`  ${c.bold(name)}  ${c.gray(`${ms(stats.median)} median · ${ms(stats.min)} min · n=${stats.n}`)}`);
  if (!cmp) {
    lines.push(`  ${VERDICT_STYLE.new(VERDICT_LABEL.new)} ${c.gray("(baseline saved — re-run to compare, or --update to move it forward)")}`);
  } else {
    const style = VERDICT_STYLE[cmp.verdict];
    const arrow = cmp.deltaPct > 0 ? "▲" : cmp.deltaPct < 0 ? "▼" : "·";
    lines.push(
      `  ${style(VERDICT_LABEL[cmp.verdict])} ${style(`${arrow} ${pct(cmp.deltaPct)}`)} ` +
        c.gray(`vs baseline ${ms(cmp.baselineMedian)} (threshold ±${(cmp.threshold * 100).toFixed(1)}%)`),
    );
  }
  return lines.join("\n");
}
