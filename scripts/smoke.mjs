import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";
import { createServer } from "node:net";

// Only ever run against our own transient process on loopback.
const server = createServer();
server.listen(0, "127.0.0.1");
await once(server, "listening");
const port = String(server.address().port);
server.close();
const origin = "http://127.0.0.1:" + port;
const temp = join(process.cwd(), ".data");
mkdirSync(temp, { recursive: true });
const dir = mkdtempSync(join(temp, "smoke-"));
const secret = () => randomBytes(32).toString("hex");
const admin = secret(),
  builder = secret(),
  ingest = secret();
let child;
async function start() {
  child = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", port],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        OPS_DATA_DIR: dir,
        OPS_ADMIN_KEY: admin,
        OPS_CHATGPT_KEY: builder,
        OPS_INGEST_KEY: ingest,
        GROQ_API_KEY: "",
        SUPABASE_SECRET_KEY: "",
      },
    },
  );
  for (let i = 0; i < 80; i++) {
    await sleep(250);
    if (child.exitCode !== null) throw new Error("Initialisation failed");
    if (
      await fetch(origin + "/api/health")
        .then((r) => r.ok)
        .catch(() => false)
    )
      return;
  }
  throw new Error("Health check timed out");
}
async function stop() {
  if (child && child.exitCode === null && !child.signalCode) {
    const exit = once(child, "exit");
    child.kill("SIGTERM");
    await exit;
  }
}
async function call(path, method = "GET", data, token, status = 200, cookie) {
  const headers = { "Content-Type": "application/json", Origin: origin, Connection: "close" };
  if (token) headers.Authorization = "Bearer " + token;
  if (cookie) headers.Cookie = cookie;
  const r = await fetch(origin + path, { method, headers, body: JSON.stringify(data), redirect: "manual" });
  assert.equal(r.status, status, method + " " + path + " returned " + r.status);
  return r;
}
try {
  await start();
  const apps = "/api/v1/apps";
  await call("/api/ops", "GET", undefined, builder, 401);
  await call("/api/process", "POST", {}, undefined, 401);
  await call("/dashboard", "GET", undefined, undefined, 307);
  await call(apps, "GET", undefined, ingest, 401);
  await call(apps, "GET", undefined, undefined, 401);
  const design = {
    name: "CRM de seguros",
    area: "Seguros",
    description: "Teste",
    fields: [{ label: "Cliente", type: "texto", required: true }],
    stages: ["Início", "Fim"],
  };
  const created = await (await call(apps, "POST", design, builder)).json();
  assert.ok(created.id);
  await call(apps, "POST", design, builder, 422);
  const detail = apps + "/" + created.id;
  await call(detail, "PATCH", { fields: [{ label: "Plano", type: "texto", required: true }] }, builder, 400);
  const extended = await (
    await call(detail, "PATCH", { fields: [{ label: "Plano", type: "texto", required: false }] }, builder)
  ).json();
  assert.equal(extended.fields.length, 2);
  const entry = { appId: created.id, values: { Cliente: "Cliente interno" } };
  await call("/api/v1/records", "POST", entry, builder, 401);
  await call("/api/v1/records", "POST", entry, ingest);
  assert(!(await (await call(detail, "GET", undefined, builder)).text()).includes("Cliente interno"));
  await stop();
  await start();
  const login = await call("/api/session", "POST", { key: admin });
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const { state } = await (await call("/api/ops", "GET", undefined, undefined, 200, cookie)).json();
  assert.equal(state.entries[0].values.Cliente, "Cliente interno");
  assert.equal(state.events.length, 3);
  const change = { action: { kind: "budget", amount: 123 }, revision: state.revision };
  await call("/api/ops", "POST", change, undefined, 200, cookie);
  await call("/api/ops", "POST", change, undefined, 409, cookie);
  await call("/api/session", "DELETE", undefined, undefined, 200, cookie);
  console.log("API authentication, role boundaries, persistence and concurrency checks passed.");
} finally {
  await stop();
  rmSync(dir, { force: true, recursive: true });
}
