import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scan } from "../scripts/lovable.mjs";
import { report } from "../src/lib/ops/model";

test("Lovable inventory ignores .env, symlinks and values and never overwrites an export", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "ops-scan-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const src = join(dir, "input");
  const out = join(dir, "output");
  mkdirSync(join(src, "supabase/migrations"), { recursive: true });
  mkdirSync(join(src, "supabase/functions/invoice"), { recursive: true });
  writeFileSync(
    join(src, "package.json"),
    JSON.stringify({ name: "solar", dependencies: { vite: "*" }, scripts: { build: "vite build" } }),
  );
  writeFileSync(join(src, "index.html"), "");
  writeFileSync(join(src, "package-lock.json"), "{}");
  writeFileSync(join(src, ".env"), "PRIVATE=hidden");
  writeFileSync(join(src, "supabase/migrations/init.sql"), "");
  writeFileSync(join(src, "supabase/functions/invoice/index.ts"), 'Deno.env.get("SECRET_NAME")');
  writeFileSync(join(src, "app.ts"), "const url = import.meta.env.VITE_URL || 'hidden'");
  writeFileSync(join(dir, "other.js"), "process.env.EXCLUDED");
  symlinkSync(join(dir, "other.js"), join(src, "link.js"));
  assert.throws(() => scan(src, join(src, "out")));
  const data = report.parse(scan(src, out));
  assert.deepEqual(data.variables, ["SECRET_NAME", "VITE_URL"]);
  assert.equal(data.sql, 1);
  assert.equal(data.functions, 1);
  assert.equal(data.docker, true);
  assert(!readFileSync(join(out, "report.json"), "utf8").includes("hidden"));
  assert(!readFileSync(join(out, "Dockerfile"), "utf8").includes("SECRET_NAME"));
  assert.throws(() => scan(src, out));
});
