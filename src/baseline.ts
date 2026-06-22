import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from "node:fs";
import { join } from "node:path";
import type { Stats } from "./stats.js";

export interface BaselineEntry {
  median: number;
  mean: number;
  min: number;
  stddev: number;
  n: number;
  updatedAt: string;
}
export type Baseline = Record<string, BaselineEntry>;

const DIR = ".benchward";
const FILE = "baseline.json";

function path(cwd: string): string {
  return join(cwd, DIR, FILE);
}

export function loadBaseline(cwd = process.cwd()): Baseline {
  const p = path(cwd);
  if (!existsSync(p)) return {};
  try {
    return JSON.parse(readFileSync(p, "utf8")) as Baseline;
  } catch {
    return {};
  }
}

export function toEntry(stats: Stats, updatedAt: string): BaselineEntry {
  return {
    median: stats.median,
    mean: stats.mean,
    min: stats.min,
    stddev: stats.stddev,
    n: stats.n,
    updatedAt,
  };
}

export function saveBaselineEntry(
  name: string,
  stats: Stats,
  cwd = process.cwd(),
  updatedAt = new Date().toISOString(),
): void {
  const base = loadBaseline(cwd);
  base[name] = toEntry(stats, updatedAt);
  mkdirSync(join(cwd, DIR), { recursive: true });
  // Atomic write (temp + rename) so concurrent benchmarks don't corrupt the file.
  const tmp = path(cwd) + `.tmp-${process.pid}`;
  writeFileSync(tmp, JSON.stringify(base, null, 2) + "\n");
  renameSync(tmp, path(cwd));
}
