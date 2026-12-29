/**
 * Sorevya's own local database, for computers without Docker. Needs PostgreSQL installed, but not its password:
 * it runs a separate copy on port 5433 and never touches the PostgreSQL already on the computer.
 *   npm run db:start   creates it the first time, then starts it
 *   npm run db:stop    stops it (the data stays in backend/.localdb)
 * Development only. It listens on this computer alone, with the same user and password as docker-compose.dev.yml.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const data = path.join(root, ".localdb");
const PORT = "5433";
const exe = process.platform === "win32" ? ".exe" : "";

function binDir() {
  const base = "C:/Program Files/PostgreSQL";
  if (process.platform === "win32" && existsSync(base)) {
    const found = readdirSync(base)
      .filter((v) => existsSync(`${base}/${v}/bin/initdb.exe`))
      .sort((a, b) => Number(b) - Number(a))[0];
    if (found) return `${base}/${found}/bin/`;
  }
  return ""; // on the PATH
}
const bin = binDir();
function run(name, args, { quiet = false, env = {}, ok = [0] } = {}) {
  const r = spawnSync(`${bin}${name}${exe}`, args, { stdio: quiet ? "ignore" : "inherit", env: { ...process.env, ...env }, windowsHide: true });
  if (r.error) throw new Error(`Couldn't run ${name}. Is PostgreSQL installed? (${r.error.message})`);
  if (!ok.includes(r.status)) throw new Error(`${name} failed. See ${path.join(data, "server.log")}`);
  return r.status;
}
const running = () => run("pg_ctl", ["-D", data, "status"], { quiet: true, ok: [0, 3, 4] }) === 0;

const command = process.argv[2];
if (command === "start") {
  const fresh = !existsSync(path.join(data, "PG_VERSION"));
  if (fresh) {
    const pw = path.join(root, ".localdb-pw");
    writeFileSync(pw, "dev\n");
    try {
      run("initdb", ["-D", data, "-U", "sorevya", "-A", "scram-sha-256", `--pwfile=${pw}`, "-E", "UTF8", "--locale=C"], { quiet: true });
    } finally {
      rmSync(pw);
    }
  }
  if (!running()) run("pg_ctl", ["-D", data, "-l", path.join(data, "server.log"), "-o", `-p ${PORT} -h localhost`, "-w", "start"], { quiet: true });
  const env = { PGPASSWORD: "dev" };
  const conn = ["-h", "localhost", "-p", PORT, "-U", "sorevya"];
  if (run("psql", [...conn, "-d", "sorevya", "-c", "SELECT 1"], { quiet: true, env, ok: [0, 2] }) === 2) run("createdb", [...conn, "sorevya"], { env });
  console.log(`Sorevya database running on localhost:${PORT}`);
} else if (command === "stop") {
  if (existsSync(data) && running()) run("pg_ctl", ["-D", data, "-m", "fast", "-w", "stop"], { quiet: true });
  console.log("Sorevya database stopped");
} else {
  console.error("Use: npm run db:start or npm run db:stop");
  process.exit(1);
}
