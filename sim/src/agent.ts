import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import type { Log } from "./tools.ts";

const inherited = [
  "HOME",
  "PATH",
  "LANG",
  "TERM",
  "HTTP_PROXY",
  "HTTPS_PROXY",
  "ALL_PROXY",
  "NO_PROXY",
  "http_proxy",
  "https_proxy",
  "all_proxy",
  "no_proxy",
  "CLAUDE_CODE_CERT_STORE",
];

type Result = {
  result: string;
  is_error: boolean;
  total_cost_usd: number;
  num_turns: number;
  duration_ms: number;
};

export type Agent = ReturnType<typeof createAgent>;

function claude(args: string[], cwd: string, limitMs: number) {
  const env = Object.fromEntries(
    inherited.flatMap((key) =>
      process.env[key] === undefined ? [] : [[key, process.env[key]]],
    ),
  );
  const child = spawn("claude", args, {
    cwd,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (chunk) => (stdout += String(chunk)));
  child.stderr.on("data", (chunk) => (stderr += String(chunk)));
  const timer = setTimeout(() => child.kill(), limitMs);
  return new Promise<string>((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(stdout);
      else reject(new Error(`claude exited with ${code}: ${stderr || stdout}`));
    });
  });
}

export function createAgent(options: {
  name: string;
  model: string;
  effort: string;
  systemFile: string;
  mcpFile: string;
  cwd: string;
  limitMs: number;
  log: Log;
}) {
  const session = randomUUID();
  let started = false;
  let spent = 0;
  return {
    name: options.name,
    async turn(prompt: string) {
      const output = await claude(
        [
          "-p",
          prompt,
          "--model",
          options.model,
          "--effort",
          options.effort,
          started ? "--resume" : "--session-id",
          session,
          "--system-prompt-file",
          options.systemFile,
          "--restricted",
          "--tools",
          "",
          "--strict-mcp-config",
          "--mcp-config",
          options.mcpFile,
          "--allowedTools",
          "mcp__sim__*",
          "--autocompact",
          "100000",
          "--output-format",
          "json",
        ],
        options.cwd,
        options.limitMs,
      );
      started = true;
      const result = JSON.parse(output) as Result;
      const cost = result.total_cost_usd - spent;
      spent = result.total_cost_usd;
      options.log({
        type: "turn",
        agent: options.name,
        prompt,
        result: result.result,
        error: result.is_error,
        cost,
        total: spent,
        steps: result.num_turns,
        ms: result.duration_ms,
      });
      if (result.is_error) throw new Error(`${options.name}: ${result.result}`);
      return result;
    },
  };
}
