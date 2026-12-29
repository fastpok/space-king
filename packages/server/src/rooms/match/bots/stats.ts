import {
  type BotSimulationConfig,
  compareOrderedResults,
  type MatchSimulationResult,
  runBotMatch,
} from "./simulation.js";

const LOCKSTEP_FAIL_TICKS = 60;

export const DEFAULT_BOT_SCENARIOS: BotSimulationConfig[] = [
  {
    name: "pure 4v4 (blue -> gold)",
    group: "pure-4v4 fill order",
    fill: ["blue", "gold"],
  },
  {
    name: "pure 4v4 (gold -> blue)",
    group: "pure-4v4 fill order",
    fill: ["gold", "blue"],
  },
  {
    name: "host blue soldier (blue -> gold)",
    group: "host blue soldier fill order",
    host: { team: "blue", role: "soldier" },
    fill: ["blue", "gold"],
  },
  {
    name: "host blue soldier (gold -> blue)",
    group: "host blue soldier fill order",
    host: { team: "blue", role: "soldier" },
    fill: ["gold", "blue"],
  },
  {
    name: "host blue worker (blue -> gold)",
    group: "host blue worker fill order",
    host: { team: "blue", role: "worker" },
    fill: ["blue", "gold"],
  },
  {
    name: "host blue worker (gold -> blue)",
    group: "host blue worker fill order",
    host: { team: "blue", role: "worker" },
    fill: ["gold", "blue"],
  },
  {
    name: "host blue king (blue -> gold)",
    group: "host blue king fill order",
    host: { team: "blue", role: "king" },
    fill: ["blue", "gold"],
  },
  {
    name: "host blue king (gold -> blue)",
    group: "host blue king fill order",
    host: { team: "blue", role: "king" },
    fill: ["gold", "blue"],
  },
  {
    name: "host gold soldier (all)",
    host: { team: "gold", role: "soldier" },
    fill: ["all"],
  },
  {
    name: "host gold worker (all)",
    host: { team: "gold", role: "worker" },
    fill: ["all"],
  },
  {
    name: "host gold king (all)",
    host: { team: "gold", role: "king" },
    fill: ["all"],
  },
];

export function runBotScenarioSuite(
  scenarios: BotSimulationConfig[] = DEFAULT_BOT_SCENARIOS,
  maxSeconds = 300,
): MatchSimulationResult[] {
  return scenarios.map((scenario) => runBotMatch({ ...scenario, maxSeconds }));
}

function printTable(results: MatchSimulationResult[]): void {
  const header = [
    "scenario",
    "winner",
    "condition",
    "time",
    "score",
    "resources",
    "deaths",
    "kingDeaths",
    "deliveries",
    "stuck",
    "lockstep",
    "wall",
  ];
  const rows = results.map((result) => [
    result.name,
    result.timeout ? "TIMEOUT" : result.winner || "-",
    result.winCondition || "-",
    `${result.durationSeconds.toFixed(1)}s`,
    `${result.blueScore}:${result.goldScore}`,
    `${result.blueResources}:${result.goldResources}`,
    String(result.deaths),
    `${result.kingDeaths.blue}:${result.kingDeaths.gold}`,
    `${result.deliveries.blue}:${result.deliveries.gold}`,
    result.stuckBots.length > 0 ? result.stuckBots.join(",") : "-",
    `${result.maxLockstepTicks}${result.maxLockstepPair ? ` ${result.maxLockstepPair.join("+")}` : ""}`,
    `${result.wallMs.toFixed(0)}ms`,
  ]);
  const widths = header.map((column, index) =>
    Math.max(column.length, ...rows.map((row) => row[index].length)),
  );
  const line = (cells: string[]) =>
    cells
      .map((cell, index) => cell.padEnd(widths[index] ?? cell.length))
      .join("  ")
      .trimEnd();
  console.log(line(header));
  console.log(line(widths.map((width) => "-".repeat(width))));
  for (const row of rows) console.log(line(row));
}

export function reportBotScenarioResults(results: MatchSimulationResult[]): {
  ok: boolean;
  issues: string[];
} {
  printTable(results);
  const issues: string[] = [];

  for (const result of results) {
    if (result.timeout) issues.push(`${result.name}: timed out`);
    if (result.stuckBots.length > 0) {
      issues.push(`${result.name}: stuck bots ${result.stuckBots.join(", ")}`);
    }
    if (result.maxLockstepTicks > LOCKSTEP_FAIL_TICKS) {
      issues.push(
        `${result.name}: lockstep ${result.maxLockstepTicks} ticks` +
          (result.maxLockstepPair ? ` (${result.maxLockstepPair.join(" + ")})` : ""),
      );
    }
  }

  const comparisons = compareOrderedResults(results);
  if (comparisons.length > 0) {
    console.log("");
    console.log("Fill-order comparisons:");
    for (const comparison of comparisons) {
      console.log(
        `  ${comparison.matches ? "OK  " : "FAIL"} ${comparison.group}: ${comparison.first} / ${comparison.second}` +
          (comparison.matches ? "" : ` (${comparison.differences.join("; ")})`),
      );
      if (!comparison.matches) {
        issues.push(`${comparison.group}: ${comparison.differences.join("; ")}`);
      }
    }
  }

  const roleDeliveries = { king: 0, soldier: 0, worker: 0 };
  for (const result of results) {
    roleDeliveries.king += result.deliveriesByRole.king;
    roleDeliveries.soldier += result.deliveriesByRole.soldier;
    roleDeliveries.worker += result.deliveriesByRole.worker;
  }
  console.log("");
  console.log(
    `Deliveries by role across ${results.length} matches: King ${roleDeliveries.king}, ` +
      `Worker ${roleDeliveries.worker}, Soldier ${roleDeliveries.soldier}`,
  );
  const maxLockstep = Math.max(0, ...results.map((result) => result.maxLockstepTicks));
  console.log(`Max lockstep: ${maxLockstep} ticks`);
  if (issues.length > 0) {
    console.log("");
    console.log("Issues:");
    for (const issue of issues) console.log(`  - ${issue}`);
  } else {
    console.log("No timeouts, stuck bots, lockstep or fill-order mismatches.");
  }
  return { ok: issues.length === 0, issues };
}

function parseArgs(argv: string[]): { json: boolean; check: boolean; maxSeconds: number } {
  const maxArg = argv.find((arg) => arg.startsWith("--max-seconds="));
  const parsedMax = maxArg ? Number(maxArg.slice("--max-seconds=".length)) : Number.NaN;
  return {
    json: argv.includes("--json"),
    check: argv.includes("--check"),
    maxSeconds: Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : 300,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = parseArgs(process.argv.slice(2));
  const results = runBotScenarioSuite(DEFAULT_BOT_SCENARIOS, args.maxSeconds);
  if (args.json) {
    console.log(JSON.stringify(results, null, 2));
  } else {
    const report = reportBotScenarioResults(results);
    if (args.check && !report.ok) process.exitCode = 1;
  }
}
