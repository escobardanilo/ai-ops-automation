import { test } from "node:test";
import assert from "node:assert/strict";
import { apply, areas, blueprint, emptySpace, steps, type Command } from "../src/lib/ops/model";
import { template } from "../src/lib/ops/templates";
import { evaluateInvoice } from "../src/lib/rules/evaluate-invoice";
import schema from "../public/chatgpt.openapi.json";

function fixture() {
  const state = emptySpace();
  const run = (cmd: Command) => apply(state, cmd, "Test");
  const spec = template("CRM");
  const appId = run({ kind: "create", spec });
  return { state, run, spec, appId };
}

test("all templates validate and match the GPT area list", () => {
  assert.deepEqual(schema.components.schemas.Blueprint.properties.area.enum, areas);
  for (const area of areas) assert.deepEqual(blueprint.parse(template(area)), template(area));
});
test("reject duplicate apps, colliding labels, scripts and invalid records", () => {
  const { run, spec, appId } = fixture();
  assert.throws(() => run({ kind: "create", spec }));
  assert.throws(() => blueprint.parse({ ...spec, code: "custom" }));
  assert.throws(() => blueprint.parse({ ...spec, stages: ["Nova", "nova "] }));
  assert.throws(() => blueprint.parse({ ...spec, fields: [{ ...spec.fields[0], label: "__proto__" }] }));
  assert.throws(() => run({ kind: "save", entry: { appId, values: {} } }));
  assert.throws(() => run({ kind: "save", entry: { appId, values: { Cliente: "Ana", Email: "bad" } } }));
  assert.throws(() => run({ kind: "save", entry: { appId, values: { Cliente: "Ana", Valor: "NaN" } } }));
  assert.throws(() => run({ kind: "save", entry: { appId, values: { Cliente: "Ana", Other: "x" } } }));
});
test("first active matching automation wins only on insertion, preserves edits and tracks usage", () => {
  const { run, state, appId } = fixture();
  const rule = { name: "Regra", appId, field: "Cliente", contains: "acme", stage: "Negociação" };
  run({ kind: "rule", spec: rule });
  const id = run({ kind: "rule", spec: { ...rule, stage: "Ganho" } });
  const entry = { appId, values: { Cliente: "Acme", Valor: "3,75" } };
  const item = run({ kind: "save", entry });
  assert.equal(state.entries[0].stage, "Ganho");
  run({ kind: "save", id: item, entry: { ...entry, stage: "Perdido" } });
  assert.equal(state.entries[0].stage, "Perdido");
  run({ kind: "toggle", group: "rules", id });
  run({ kind: "save", entry });
  assert.equal(state.entries[0].stage, "Negociação");
  assert.equal(state.usage[0].runs, 2);
  assert(!JSON.stringify(state.events).includes("Acme"));
});
test("additive updates keep records and existing schema intact", () => {
  const { state, run, appId } = fixture();
  run({ kind: "save", entry: { appId, values: { Cliente: "Ana" } } });
  run({
    kind: "extend",
    id: appId,
    changes: { fields: [{ label: "Origem", type: "texto", required: false }], stages: ["Em espera"] },
  });
  assert.equal(state.apps[0].fields.length, 5);
  assert.equal(state.entries[0].values.Cliente, "Ana");
  assert.throws(() => run({ kind: "extend", id: appId, changes: { stages: ["Ganho"] } }));
  assert.equal(state.apps[0].stages.length, 5);
});
test("a Lovable inventory cannot skip the human migration checks", () => {
  const { state, run } = fixture();
  const id = run({ kind: "create", spec: template("Energia"), imported: true });
  assert.throws(() => run({ kind: "migrate", id, step: steps.length }));
  assert.equal(state.apps[0].step, 0);
  for (let step = 1; step <= steps.length; step++) run({ kind: "migrate", id, step });
  assert.equal(state.apps[0].step, steps.length);
});
test("the legacy duplicate and high-value safeguards remain active", () => {
  const invoice = {
    supplier: "Test",
    invoiceNumber: "42",
    amount: 6000,
    currency: "EUR",
    issueDate: null,
    dueDate: null,
  };
  assert.equal(evaluateInvoice({ invoice, supplierVerified: true, isDuplicate: true }).action, "blocked");
  assert.equal(
    evaluateInvoice({ invoice, supplierVerified: true, isDuplicate: false }).action,
    "human_review",
  );
});
