import { z } from "zod";

export const areas = [
  "CRM",
  "Energia",
  "Telecomunicações",
  "Seguros",
  "Contact center",
  "Documentos",
  "Operações",
  "Financeiro",
  "Outros",
] as const;
export const formats = ["texto", "número", "data", "email"] as const;
export const steps = [
  "Código e dependências inventariados",
  "Build independente testado em homologação",
  "Banco, arquivos, contas e permissões validados",
  "Integrações, backups e reversão testados",
  "Tráfego transferido e operação confirmada",
];
const title = z.string().trim().min(1).max(64);
const label = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .refine((v) => !["__proto__", "constructor", "prototype"].includes(v));
const field = z.strictObject({ label, type: z.enum(formats), required: z.boolean() });
const distinct = (list: string[]) => new Set(list.map((s) => s.toLowerCase())).size === list.length;
export const blueprint = z.strictObject({
  name: title,
  area: z.enum(areas),
  description: z.string().trim().max(350),
  fields: z
    .array(field)
    .min(1)
    .max(20)
    .refine((a) => distinct(a.map((f) => f.label)), "Use nomes de campos diferentes."),
  stages: z.array(label).min(2).max(10).refine(distinct, "Use etapas diferentes."),
});
export const extension = z
  .strictObject({
    name: title.optional(),
    description: blueprint.shape.description.optional(),
    fields: z
      .array(field.extend({ required: z.literal(false) }))
      .max(19)
      .optional(),
    stages: z.array(label).max(8).optional(),
  })
  .refine((v) => v.name || v.description !== undefined || v.fields?.length || v.stages?.length);
export const report = z.object({
  project: title,
  vite: z.boolean(),
  supabase: z.boolean(),
  sql: z.number().int().nonnegative(),
  functions: z.number().int().nonnegative(),
  variables: z.array(z.string().regex(/^[A-Z0-9_]{1,100}$/)).max(150),
  docker: z.boolean(),
});
const id = z.string().min(1).max(64);
export const entryInput = z.strictObject({
  appId: id,
  values: z.record(label, z.string().trim().max(1000)),
  stage: label.optional(),
});
const agentSpec = z.strictObject({ name: title, instructions: z.string().trim().min(5).max(1800) });
const ruleSpec = z.strictObject({
  name: title,
  appId: id,
  field: label,
  contains: z.string().trim().min(1).max(150),
  stage: label,
});
const cost = z.number().min(0).max(10000000);
export const command = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("create"),
    spec: blueprint,
    imported: z.boolean().optional(),
    report: report.optional(),
  }),
  z.strictObject({ kind: z.literal("extend"), id, changes: extension }),
  z.strictObject({ kind: z.literal("save"), id: id.optional(), entry: entryInput }),
  z.strictObject({ kind: z.literal("remove"), id }),
  z.strictObject({ kind: z.literal("migrate"), id, step: z.number().int().min(0).max(steps.length) }),
  z.strictObject({ kind: z.literal("agent"), spec: agentSpec }),
  z.strictObject({ kind: z.literal("rule"), spec: ruleSpec }),
  z.strictObject({ kind: z.literal("toggle"), id, group: z.enum(["agents", "rules"]) }),
  z.strictObject({ kind: z.literal("price"), id, monthly: cost }),
  z.strictObject({ kind: z.literal("budget"), amount: cost }),
]);
export type Spec = z.infer<typeof blueprint>;
export type Command = z.infer<typeof command>;
export type App = Spec & {
  id: string;
  created: number;
  step: number;
  monthly: number;
  report?: z.infer<typeof report>;
};
export type Entry = Required<z.infer<typeof entryInput>> & { id: string; updated: number };
export type Agent = z.infer<typeof agentSpec> & { id: string; active: boolean; created: number };
type Rule = z.infer<typeof ruleSpec> & { id: string; active: boolean };
export type Usage = { day: string; appId: string; runs: number; ai: number; euros: number; tokens: number };
export type Audit = { time: number; source: string; message: string };
export type Space = {
  apps: App[];
  entries: Entry[];
  agents: Agent[];
  rules: Rule[];
  usage: Usage[];
  events: Audit[];
  budget: number;
  revision: number;
};
export type Services = {
  demo: boolean;
  groq: boolean;
  documents: boolean;
  chatgpt: boolean;
  ingest: boolean;
};
export const dayMs = 86400000;
export const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);
export const locationName = (app: App) =>
  app.step === steps.length ? "Independente" : app.step ? "Em migração" : "Lovable";
export const emptySpace = (): Space => ({
  apps: [],
  entries: [],
  agents: [],
  rules: [],
  usage: [],
  events: [],
  budget: 0,
  revision: 0,
});
export class Invalid extends Error {}

export function log(space: Space, source: string, message: string) {
  space.events.unshift({ time: Date.now(), source, message });
  space.events.length = Math.min(space.events.length, 100);
  space.revision++;
}

export function recordUsage(
  space: Space,
  appId: string,
  runs: number,
  ai: number,
  euros: number,
  tokens: number,
) {
  const day = isoDay(Date.now());
  space.usage = space.usage.filter((u) => u.day >= isoDay(Date.now() - 90 * dayMs));
  const usage = space.usage.find((u) => u.day === day && u.appId === appId);
  if (!usage) space.usage.push({ day, appId, runs, ai, euros, tokens });
  else {
    usage.runs += runs;
    usage.ai += ai;
    usage.euros += euros;
    usage.tokens += tokens;
  }
}

function ensureUnique(space: Space, name: string, except?: string) {
  if (space.apps.some((a) => a.id !== except && a.name.toLowerCase() === name.toLowerCase()))
    throw new Invalid("Já existe uma aplicação com esse nome.");
}
function find<T extends { id: string }>(list: T[], id: string) {
  const item = list.find((x) => x.id === id);
  if (!item) throw new Invalid("O item solicitado não existe.");
  return item;
}

function saveEntry(space: Space, cmd: Extract<Command, { kind: "save" }>, source: string) {
  const { values, appId } = cmd.entry;
  const app = find(space.apps, appId);
  const old = cmd.id ? find(space.entries, cmd.id) : null;
  let stage = cmd.entry.stage ?? old?.stage ?? app.stages[0];
  if (old && old.appId !== appId) throw new Invalid("A aplicação não corresponde ao registro.");
  if (!app.stages.includes(stage)) throw new Invalid("Etapa desconhecida.");
  if (Object.keys(values).some((key) => !app.fields.some((f) => f.label === key)))
    throw new Invalid("Campo desconhecido.");
  for (const f of app.fields) {
    const value = Object.hasOwn(values, f.label) ? values[f.label] : "";
    if (!value && !f.required) continue;
    if (
      !value ||
      (f.type === "email" && !z.email().safeParse(value).success) ||
      (f.type === "número" && !/^-?\d+([.,]\d+)?$/.test(value)) ||
      (f.type === "data" && !z.iso.date().safeParse(value).success)
    )
      throw new Invalid("Verifique o campo “" + f.label + "”.");
  }
  if (!Object.values(values).some(Boolean)) throw new Invalid("Preencha pelo menos um campo.");
  if (!old) {
    if (space.entries.length >= 5000) throw new Invalid("O espaço atingiu o limite de 5.000 registros.");
    const rule = space.rules.find(
      (r) =>
        r.active &&
        r.appId === appId &&
        Object.hasOwn(values, r.field) &&
        values[r.field].toLowerCase().includes(r.contains.toLowerCase()),
    );
    if (rule) {
      stage = rule.stage;
      recordUsage(space, appId, 1, 0, 0, 0);
      log(space, source, rule.name + " executada em " + app.name);
    }
  }
  const entry = { id: old?.id ?? crypto.randomUUID(), appId, values, stage, updated: Date.now() };
  space.entries = [entry, ...space.entries.filter((e) => e.id !== entry.id)];
  log(space, source, (old ? "Registro atualizado em " : "Registro criado em ") + app.name + " · " + stage);
  return entry.id;
}

// Call with a private copy or inside a transaction. No user-supplied code is evaluated.
export function apply(space: Space, input: Command, source: string) {
  const cmd = command.parse(input);
  const id = crypto.randomUUID();
  switch (cmd.kind) {
    case "create": {
      if (space.apps.length >= 100) throw new Invalid("O espaço atingiu o limite de 100 aplicações.");
      ensureUnique(space, cmd.spec.name);
      space.apps.unshift({
        ...cmd.spec,
        id,
        created: Date.now(),
        monthly: 0,
        step: cmd.imported ? 0 : steps.length,
        report: cmd.report,
      });
      log(
        space,
        source,
        (cmd.imported ? "Projeto Lovable cadastrado · " : "Aplicação criada · ") + cmd.spec.name,
      );
      return id;
    }
    case "extend": {
      const app = find(space.apps, cmd.id);
      const spec = blueprint.parse({
        name: cmd.changes.name ?? app.name,
        description: cmd.changes.description ?? app.description,
        area: app.area,
        fields: [...app.fields, ...(cmd.changes.fields ?? [])],
        stages: [...app.stages, ...(cmd.changes.stages ?? [])],
      });
      ensureUnique(space, spec.name, cmd.id);
      Object.assign(app, spec);
      log(space, source, "Estrutura atualizada · " + app.name);
      return cmd.id;
    }
    case "save":
      return saveEntry(space, cmd, source);
    case "remove": {
      const item = find(space.entries, cmd.id);
      space.entries = space.entries.filter((e) => e.id !== item.id);
      log(space, source, "Registro excluído de " + find(space.apps, item.appId).name);
      return item.id;
    }
    case "migrate": {
      const app = find(space.apps, cmd.id);
      if (Math.abs(app.step - cmd.step) !== 1)
        throw new Invalid("Confirme cada etapa da migração em sequência.");
      app.step = cmd.step;
      log(space, source, "Migração · " + app.name + " · etapa " + app.step + " de " + steps.length);
      return app.id;
    }
    case "agent":
      if (space.agents.length >= 50) throw new Invalid("Limite de agentes atingido.");
      space.agents.unshift({ ...cmd.spec, id, active: true, created: Date.now() });
      log(space, source, "Agente criado · " + cmd.spec.name);
      return id;
    case "rule": {
      const app = find(space.apps, cmd.spec.appId);
      if (!app.fields.some((f) => f.label === cmd.spec.field) || !app.stages.includes(cmd.spec.stage))
        throw new Invalid("Campo ou etapa inválidos para esta aplicação.");
      if (space.rules.length >= 100) throw new Invalid("Limite de automações atingido.");
      space.rules.unshift({ ...cmd.spec, id, active: true });
      log(space, source, "Automação criada · " + cmd.spec.name);
      return id;
    }
    case "toggle": {
      const item = find<{ id: string; active: boolean; name: string }>(space[cmd.group], cmd.id);
      item.active = !item.active;
      log(space, source, item.name + (item.active ? " · ativado" : " · pausado"));
      return item.id;
    }
    case "price": {
      const app = find(space.apps, cmd.id);
      app.monthly = cmd.monthly;
      log(space, source, "Custo mensal atualizado · " + app.name);
      return app.id;
    }
    case "budget":
      space.budget = cmd.amount;
      log(space, source, "Orçamento mensal atualizado");
      return "budget";
  }
}
