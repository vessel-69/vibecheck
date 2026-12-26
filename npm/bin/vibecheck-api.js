#!/usr/bin/env node
import { spawn } from "node:child_process";

const args = process.argv.slice(2);
const attempts = [
  ["uvx", ["--from", "vibecheck-api", "vibecheck-api", ...args]],
  ["uv", ["tool", "run", "--from", "vibecheck-api", "vibecheck-api", ...args]],
];

function run(index) {
  if (index >= attempts.length) {
    console.error(
      "vibecheck-api needs Python 3.11+, uv, and Docker. Install uv: https://docs.astral.sh/uv/"
    );
    process.exit(1);
  }
  const [command, commandArgs] = attempts[index];
  const child = spawn(command, commandArgs, {
    stdio: "inherit",
    env: process.env,
  });
  let resolved = false;
  child.on("error", (error) => {
    if (resolved) return;
    if (error.code === "ENOENT") {
      resolved = true;
      run(index + 1);
      return;
    }
    resolved = true;
    console.error(error.message);
    process.exit(1);
  });
  child.on("exit", (code, signal) => {
    if (resolved) return;
    resolved = true;
    if (signal) {
      process.kill(process.pid, signal);
      return;
    }
    process.exit(code ?? 1);
  });
}

run(0);
