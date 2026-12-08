import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import dotenv from "dotenv";

const apiDir = path.resolve(import.meta.dirname, "..");
const envCandidates = [path.join(apiDir, ".env"), path.resolve(apiDir, "../../.env")];

for (const candidate of envCandidates) {
  if (existsSync(candidate)) {
    dotenv.config({ path: candidate, quiet: true });
  }
}

const args = process.argv.slice(2);
const prismaBin = path.join(
  apiDir,
  "node_modules",
  ".bin",
  process.platform === "win32" ? "prisma.cmd" : "prisma",
);

const result = spawnSync(prismaBin, args, {
  cwd: apiDir,
  stdio: "inherit",
  env: process.env,
  shell: process.platform === "win32",
});

process.exit(result.status ?? 1);
