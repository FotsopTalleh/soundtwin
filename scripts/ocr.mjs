// Runs the local OCR service (ocr/server.py) from its virtualenv. `--setup` creates the venv and installs deps.
import { spawnSync, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const dir = path.join(process.cwd(), "ocr");
const win = process.platform === "win32";
const venvPy = path.join(dir, ".venv", win ? "Scripts/python.exe" : "bin/python");
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { cwd: dir, stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

if (process.argv.includes("--setup") || !existsSync(venvPy)) {
  run(win ? "python" : "python3", ["-m", "venv", ".venv"]);
  run(venvPy, ["-m", "pip", "install", "-q", "-r", "requirements.txt"]);
  if (process.argv.includes("--setup")) process.exit(0);
}
spawn(venvPy, ["server.py"], { cwd: dir, stdio: "inherit" }).on("exit", (c) => process.exit(c ?? 0));
