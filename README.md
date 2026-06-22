# benchward

**Catch performance regressions locally, before you push.** Zero-config, language-agnostic: benchmark any command, keep a baseline, fail on regression.

Most benchmark-regression tooling lives in **CI** (GitHub Actions, conbench) — you find out a commit slowed things down *after* you pushed. benchward runs on your machine: it times any command, saves a **local baseline**, and tells you on the next run whether you got slower — with a non-zero exit code you can wire into a pre-push hook.

```sh
# set a baseline for "build"
npx benchward run build --update -- npm run build

# later, after some changes — did it get slower?
npx benchward run build -- npm run build
```

```
  build  2.41s median · 2.38s min · n=10
  REGRESSION ▲ +18.7% vs baseline 2.03s (threshold ±10.0%)
```

Exit code `1` on a regression → perfect for `.git/hooks/pre-push` or CI.

## Why benchward

- **Local-first** — no cloud, no CI service, no account. The baseline is a JSON file in `.benchward/`.
- **Language-agnostic** — it benchmarks *any* command (`npm run build`, `node x.js`, `cargo build`, `pytest`…).
- **Robust to noise** — uses the **median** of N runs (default 10) plus a warmup, and a **noise guard** that won't flag a change smaller than your run-to-run jitter.
- **CI/hook ready** — meaningful exit codes; `--threshold` to tune sensitivity.
- **Zero runtime dependencies.**

## Usage

```sh
benchward run <name> -- <command...>     # benchmark and compare to baseline
benchward run <name> --update -- <cmd>   # save this run as the baseline

# options
--runs <n>          timed runs (default 10)
--warmup <n>        discarded warmup runs (default 1)
--threshold <p>     regression threshold as a fraction (default 0.1 = 10%)
--json              emit the result as JSON on stdout (chrono stays on stderr)
--no-fail           report only, always exit 0
```

### JSON output

`--json` prints a machine-readable result (timings, the baseline comparison, and the regression verdict / exit reason) to **stdout**, while the human-readable chrono is written to **stderr** — so piping stdout stays clean:

```sh
benchward run build --json -- npm run build | jq '.regression'
```

```json
{
  "name": "build",
  "timings": { "n": 10, "median": 2410, "mean": 2422, "min": 2380, "stddev": 31, "samples": [/* … */] },
  "comparison": {
    "verdict": "regression",
    "deltaPct": 0.187,
    "baselineMedian": 2030,
    "currentMedian": 2410,
    "threshold": 0.1
  },
  "verdict": "regression",
  "regression": true,
  "baselineSaved": false
}
```

The first run for a name auto-saves a baseline. Re-run to compare; use `--update` to move the baseline forward once a change is intentional.

### Pre-push hook

```sh
# .git/hooks/pre-push
npx benchward run build -- npm run build || {
  echo "Build got slower — see above. Use --update if this is expected."; exit 1; }
```

## How it decides

A run is a **regression** when the median is more than `threshold` slower than the baseline **and** the absolute change is larger than the measurement noise (baseline + current stddev). The median makes it robust to outliers; the noise guard keeps it from crying wolf on jittery machines.

> Note: wall-clock benchmarking is inherently noisy. benchward is built to catch real, sizeable regressions before they ship — not to replace a rigorous statistical microbenchmark harness. Increase `--runs` on noisy machines.

## Develop

```sh
pnpm install
pnpm test        # vitest — stats, runner, baseline
pnpm typecheck
pnpm build       # → dist/
```

The stats engine, runner and baseline store are pure modules, fully unit-tested.

## Free vs Pro

- **Free** — benchmark any command, local baselines, regression detection, exit codes, and `--json` output for scripts and dashboards.
- **Pro** (planned) — track baselines per git branch/commit, an HTML trend report over time, and multi-benchmark suites from a config file.

## License

MIT
