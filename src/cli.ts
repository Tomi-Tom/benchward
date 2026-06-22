import { parseArgs } from "node:util";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { measure, commandRunner } from "./runner.js";
import { summarize, compare } from "./stats.js";
import { loadBaseline, saveBaselineEntry } from "./baseline.js";
import { renderResult, buildJsonResult } from "./report.js";
import { color as c } from "./color.js";

const VERSION = "0.2.0";

const HELP = `
benchward — catch performance regressions locally, before you push.

Usage
  benchward run <name> -- <command...>     benchmark a command vs its baseline

Options
  --runs <n>          timed runs (default: 10)
  --warmup <n>        discarded warmup runs (default: 1)
  --threshold <p>     regression threshold, fraction (default: 0.1 = 10%)
  --update            save this run as the new baseline (.benchward/baseline.json)
  --json              print the result as JSON on stdout (chrono goes to stderr)
  --no-fail           never exit non-zero, even on a regression
  --version, --help

Examples
  benchward run build -- npm run build
  benchward run sort --runs 20 -- node sort-bench.js
  benchward run build --update -- npm run build     # set the baseline

Exit code 1 means a regression beyond the threshold (great for pre-push hooks / CI).
`;

export function main(argv = process.argv.slice(2)): number {
  const ddIndex = argv.indexOf("--");
  const head = ddIndex === -1 ? argv : argv.slice(0, ddIndex);
  const command = ddIndex === -1 ? "" : argv.slice(ddIndex + 1).join(" ");

  let values: Record<string, unknown>;
  let positionals: string[];
  try {
    ({ values, positionals } = parseArgs({
      args: head,
      allowPositionals: true,
      options: {
        runs: { type: "string" },
        warmup: { type: "string" },
        threshold: { type: "string" },
        update: { type: "boolean", default: false },
        json: { type: "boolean", default: false },
        "no-fail": { type: "boolean", default: false },
        version: { type: "boolean", default: false },
        help: { type: "boolean", default: false },
      },
    }));
  } catch (err) {
    process.stderr.write(c.red("error: ") + (err as Error).message + "\n");
    return 2;
  }

  if (values.help) return process.stdout.write(HELP + "\n"), 0;
  if (values.version) return process.stdout.write(`benchward ${VERSION}\n`), 0;

  if (positionals[0] !== "run") {
    process.stderr.write(c.red("error: ") + "expected: benchward run <name> -- <command>\n");
    return 2;
  }
  const name = positionals[1];
  if (!name) {
    process.stderr.write(c.red("error: ") + "missing benchmark <name>.\n");
    return 2;
  }
  if (!command) {
    const hint =
      ddIndex === -1 && positionals.length > 2
        ? " Did you forget `--` before the command? e.g. benchward run build -- npm run build"
        : "";
    process.stderr.write(c.red("error: ") + "missing command after `--`." + hint + "\n");
    return 2;
  }

  const runs = numOpt(values.runs, 10);
  const warmup = numOpt(values.warmup, 1);
  const threshold = numOpt(values.threshold, 0.1);
  if (
    [runs, warmup, threshold].some((n) => Number.isNaN(n)) ||
    runs <= 0 ||
    warmup < 0 ||
    threshold < 0
  ) {
    process.stderr.write(
      c.red("error: ") + "--runs (>0), --warmup (>=0), --threshold (>=0) must be valid numbers.\n",
    );
    return 2;
  }

  // With --json, all human-readable output goes to stderr so that stdout
  // stays a clean JSON stream that can be piped (e.g. `benchward … --json | jq`).
  const json = Boolean(values.json);
  const chrono = json ? process.stderr : process.stdout;

  chrono.write(c.gray(`  benchmarking "${name}" (${runs} runs)…\n`));
  let samples: number[];
  try {
    samples = measure(commandRunner(command), { runs, warmup });
  } catch (err) {
    process.stderr.write(c.red("error: ") + (err as Error).message + "\n");
    return 2;
  }

  const stats = summarize(samples);
  const baseline = loadBaseline();
  const entry = baseline[name];
  const cmp = entry ? compare(entry.median, stats, threshold, entry.stddev) : null;

  chrono.write(renderResult(name, stats, cmp) + "\n\n");

  const baselineSaved = !entry || values.update;
  if (baselineSaved) {
    saveBaselineEntry(name, stats);
    if (entry && values.update) chrono.write(c.gray("  baseline updated.\n\n"));
  }

  if (json) {
    process.stdout.write(
      JSON.stringify(buildJsonResult(name, stats, cmp, Boolean(baselineSaved)), null, 2) + "\n",
    );
  }

  if (!values["no-fail"] && cmp?.verdict === "regression") return 1;
  return 0;
}

function numOpt(v: unknown, dflt: number): number {
  return v === undefined ? dflt : Number(v);
}

// Only run (and exit) when invoked as the CLI, so the module stays importable.
// realpathSync resolves the .bin symlink (npx) on both sides for a reliable match.
function isMainModule(): boolean {
  try {
    return Boolean(process.argv[1]) && realpathSync(process.argv[1]!) === fileURLToPath(import.meta.url);
  } catch {
    return true;
  }
}
if (isMainModule()) process.exit(main());
