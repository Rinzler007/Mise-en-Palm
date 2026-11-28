import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../../", import.meta.url));
const python = fileURLToPath(
  new URL("../../backend/.venv/bin/python", import.meta.url),
);
if (!existsSync(python)) {
  console.error("Run npm run setup:backend first.");
  process.exit(1);
}
const migration = spawnSync(
  python,
  ["backend/manage.py", "migrate", "--noinput"],
  { cwd: root, stdio: "inherit" },
);
if (migration.status !== 0) process.exit(1);
const frontend = fileURLToPath(new URL("../", import.meta.url));
const children = [
  spawn(
    python,
    ["backend/manage.py", "runserver", "127.0.0.1:8000", "--noreload"],
    { cwd: root, stdio: "inherit" },
  ),
  spawn(
    process.execPath,
    ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--strictPort"],
    { cwd: frontend, stdio: "inherit" },
  ),
];
let closing = false;
function stop(code = 0) {
  if (closing) return;
  closing = true;
  for (const child of children) child.kill("SIGTERM");
  setTimeout(() => process.exit(code), 300).unref();
}
for (const child of children) {
  child.on("error", (error) => {
    console.error(error.message);
    stop(1);
  });
  child.on("exit", (code) => {
    if (!closing) stop(code ?? 1);
  });
}
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
