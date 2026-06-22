import { describe, it, expect } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { median, mean, stddev, summarize, compare } from "../src/stats.js";
import { measure } from "../src/runner.js";
import { saveBaselineEntry, loadBaseline } from "../src/baseline.js";
import { buildJsonResult } from "../src/report.js";

describe("stats", () => {
  it("median handles odd and even lengths", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([])).toBe(0);
  });
  it("mean and stddev", () => {
    expect(mean([2, 4, 6])).toBe(4);
    expect(stddev([2, 4, 6])).toBeCloseTo(2, 5);
    expect(stddev([5])).toBe(0);
  });
  it("summarize reports robust stats", () => {
    const s = summarize([10, 12, 11, 100]); // 100 is an outlier
    expect(s.n).toBe(4);
    expect(s.median).toBe(11.5);
    expect(s.min).toBe(10);
  });
});

describe("compare verdicts", () => {
  it("flags a regression beyond the threshold", () => {
    const r = compare(100, summarize([130, 132, 131]), 0.1);
    expect(r.verdict).toBe("regression");
    expect(r.deltaPct).toBeCloseTo(0.31, 2);
  });
  it("flags an improvement beyond the threshold", () => {
    const r = compare(100, summarize([70, 71, 69]), 0.1);
    expect(r.verdict).toBe("improvement");
  });
  it("treats small changes as stable (noise)", () => {
    expect(compare(100, summarize([103, 105, 104]), 0.1).verdict).toBe("stable");
  });
  it("treats a non-positive baseline as 'new' (no false 'stable')", () => {
    expect(compare(0, summarize([10, 11]), 0.1).verdict).toBe("new");
  });

  it("noise guard: a change within run-to-run noise stays stable", () => {
    // delta ~+12.5% (over the 10% threshold) but within the ±noise band → jitter.
    const r = compare(100, summarize([112, 113, 108, 115]), 0.1, 10);
    expect(r.verdict).toBe("stable");
  });

  it("noise guard does NOT suppress a clear regression beyond the noise", () => {
    const r = compare(100, summarize([150, 151, 149]), 0.1, 2);
    expect(r.verdict).toBe("regression");
  });
});

describe("buildJsonResult (--json payload)", () => {
  it("reports timings, the comparison and a regression verdict", () => {
    const stats = summarize([130, 132, 131]);
    const cmp = compare(100, stats, 0.1);
    const json = buildJsonResult("build", stats, cmp, false);

    expect(json.name).toBe("build");
    expect(json.timings.n).toBe(3);
    expect(json.timings.median).toBe(131);
    expect(json.timings.samples).toEqual([130, 132, 131]);
    expect(json.comparison?.verdict).toBe("regression");
    expect(json.comparison?.baselineMedian).toBe(100);
    expect(json.verdict).toBe("regression");
    expect(json.regression).toBe(true);
    expect(json.baselineSaved).toBe(false);
    // Must be serialisable for clean stdout piping.
    expect(JSON.parse(JSON.stringify(json)).regression).toBe(true);
  });

  it("uses the 'new' verdict (no comparison) on a first run", () => {
    const json = buildJsonResult("build", summarize([10, 11, 12]), null, true);
    expect(json.comparison).toBeNull();
    expect(json.verdict).toBe("new");
    expect(json.regression).toBe(false);
    expect(json.baselineSaved).toBe(true);
  });
});

describe("measure", () => {
  it("runs warmup + timed runs and returns one sample per timed run", () => {
    let calls = 0;
    const samples = measure(() => { calls++; }, { runs: 5, warmup: 2 });
    expect(samples).toHaveLength(5);
    expect(calls).toBe(7); // 2 warmup + 5 timed
    expect(samples.every((s) => s >= 0)).toBe(true);
  });
});

describe("baseline round-trip", () => {
  it("saves and reloads a baseline entry", () => {
    const dir = mkdtempSync(join(tmpdir(), "benchward-"));
    try {
      saveBaselineEntry("build", summarize([10, 12, 11]), dir, "2026-06-22T00:00:00Z");
      const base = loadBaseline(dir);
      expect(base.build!.median).toBe(11);
      expect(base.build!.updatedAt).toBe("2026-06-22T00:00:00Z");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it("returns an empty baseline when none exists", () => {
    const dir = mkdtempSync(join(tmpdir(), "benchward-"));
    try {
      expect(loadBaseline(dir)).toEqual({});
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
