export interface Stats {
  n: number;
  median: number;
  mean: number;
  min: number;
  stddev: number;
  samples: number[];
}

export type Verdict = "regression" | "improvement" | "stable" | "new";

export interface Comparison {
  verdict: Verdict;
  /** Relative change of the median vs baseline, e.g. 0.25 = +25% slower. */
  deltaPct: number;
  baselineMedian: number;
  currentMedian: number;
  threshold: number;
}

export function median(xs: number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[mid - 1]! + s[mid]!) / 2 : s[mid]!;
}

export function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

export function stddev(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  const variance = xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1);
  return Math.sqrt(variance);
}

/** Summarise raw timing samples (milliseconds) into robust statistics. */
export function summarize(samples: number[]): Stats {
  return {
    n: samples.length,
    median: median(samples),
    mean: mean(samples),
    min: samples.length ? Math.min(...samples) : 0,
    stddev: stddev(samples),
    samples,
  };
}

/**
 * Compare a current run's median against a baseline median. We use the median
 * (robust to outliers) and a relative threshold so noise doesn't trip the alarm.
 */
export function compare(
  baselineMedian: number,
  current: Stats,
  threshold = 0.1,
  baselineStddev = 0,
): Comparison {
  // A non-positive baseline can't be compared against (would silently hide any
  // regression as a 0% change) — treat it as if there were no baseline.
  if (baselineMedian <= 0) {
    return { verdict: "new", deltaPct: 0, baselineMedian, currentMedian: current.median, threshold };
  }
  const deltaPct = (current.median - baselineMedian) / baselineMedian;
  let verdict: Verdict = "stable";
  if (deltaPct > threshold) verdict = "regression";
  else if (deltaPct < -threshold) verdict = "improvement";
  // Noise guard: a change smaller than the measurement noise (baseline + current
  // run-to-run stddev) is most likely jitter, not a real perf change.
  const noiseBand = baselineStddev + current.stddev;
  if (verdict !== "stable" && Math.abs(current.median - baselineMedian) <= noiseBand) {
    verdict = "stable";
  }
  return { verdict, deltaPct, baselineMedian, currentMedian: current.median, threshold };
}
