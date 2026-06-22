import { spawnSync } from "node:child_process";

export interface RunOptions {
  runs?: number;
  warmup?: number;
}

/**
 * Time `runOnce` `runs` times after `warmup` discarded runs, returning the
 * per-run durations in milliseconds. Pure timing logic — pass any thunk, so it
 * is testable without spawning a process.
 */
export function measure(runOnce: () => void, opts: RunOptions = {}): number[] {
  const runs = Math.max(1, opts.runs ?? 10);
  const warmup = Math.max(0, opts.warmup ?? 1);
  for (let i = 0; i < warmup; i++) runOnce();
  const samples: number[] = [];
  for (let i = 0; i < runs; i++) {
    const t = performance.now();
    runOnce();
    samples.push(performance.now() - t);
  }
  return samples;
}

/** A thunk that runs a shell command once, throwing if it exits non-zero. */
export function commandRunner(command: string): () => void {
  return () => {
    const r = spawnSync(command, { shell: true, stdio: "ignore" });
    if (r.error) throw r.error;
    if (r.signal != null) throw new Error(`command killed by ${r.signal}: ${command}`);
    if (r.status !== 0) throw new Error(`command failed (exit ${r.status}): ${command}`);
  };
}
