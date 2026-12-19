import { useState, type FormEvent, type ReactNode } from "react";
import { z } from "zod";
import { Copy, Download, Plus, Search, Sparkles, X } from "lucide-react";
import { areas, blueprint, formats, report, type Spec } from "@/lib/ops/model";
import { gptPrompt, template } from "@/lib/ops/templates";
import { AppIcon, Empty, pages, summarize, type FormProps, type Modal, type Page } from "./ui";
import { download, Events } from "./workspace";

export const titles: Record<Modal, string> = {
  builder: "Nova aplicação",
  search: "Pesquisar",
  record: "Registro",
  agent: "Novo agente",
  rule: "Nova automação",
  run: "Executar agente",
  import: "Importar projeto Lovable",
  edit: "Editar estrutura",
  profile: "Minha conta",
  alerts: "Notificações",
  budget: "Orçamento mensal",
  price: "Custo mensal",
  remove: "Excluir registro",
};
type Props = FormProps & { error: (e: unknown) => void };
function options(items: readonly string[]) {
  return items.map((item) => <option key={item}>{item}</option>);
}
function FieldsForm({
  children,
  onSubmit,
  label,
  busy,
  error,
}: {
  children: ReactNode;
  onSubmit: (data: FormData) => Promise<void>;
  label: string;
  busy: boolean;
  error: Props["error"];
}) {
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    error("");
    try {
      await onSubmit(new FormData(e.currentTarget));
    } catch (e) {
      error(e);
    }
  }
  return (
    <form className="op-stack" onSubmit={submit}>
      {children}
      <button className="op-primary" type="submit" disabled={busy}>
        {busy ? "Processando…" : label}
      </button>
    </form>
  );
}

function Builder({ popup, space, busy, services, save, go, error, infer }: Props) {
  const app = popup.kind === "edit" ? space.apps.find((a) => a.id === popup.id) : undefined;
  const importing = popup.kind === "import";
  const [mode, setMode] = useState(popup.id === "json" ? "json" : popup.id === "ai" ? "ai" : "model");
  const [spec, setSpec] = useState<Spec>(
    app
      ? {
          name: app.name,
          description: app.description,
          area: app.area,
          fields: app.fields,
          stages: app.stages,
        }
      : { ...template("CRM"), name: "" },
  );
  const [inventory, setInventory] = useState<z.infer<typeof report>>();
  const [copied, setCopied] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [raw, setRaw] = useState("");
  function modify(index: number, change: Partial<Spec["fields"][number]>) {
    setSpec({ ...spec, fields: spec.fields.map((f, i) => (i === index ? { ...f, ...change } : f)) });
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(gptPrompt + prompt);
      setCopied(true);
    } catch {
      error("Selecione e copie as instruções exibidas abaixo.");
    }
  }
  const assistant = (
    <div className="op-note op-stack">
      <p>Copie as instruções, complete o pedido no ChatGPT e cole a resposta na aba JSON.</p>
      <button type="button" className="op-link" onClick={copy}>
        <Copy />
        {copied ? "Instruções copiadas" : "Copiar instruções para o ChatGPT"}
      </button>
      <details>
        <summary>Ver instruções</summary>
        <p>
          {gptPrompt}
          {prompt}
        </p>
      </details>
    </div>
  );
  const name = (
    <label>
      Nome da aplicação
      <input
        required
        maxLength={64}
        value={spec.name}
        onChange={(e) => setSpec({ ...spec, name: e.target.value })}
        placeholder="Ex. Propostas comerciais"
      />
    </label>
  );
  return (
    <div className="op-stack">
      {!app && !importing && (
        <div className="op-tabs">
          {[
            ["model", "Estrutura"],
            ["ai", "Criar com IA"],
            ["json", "JSON"],
          ].map(([value, label]) => (
            <button
              key={value}
              disabled={busy}
              aria-pressed={mode === value}
              onClick={() => {
                setMode(value);
                error("");
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {mode === "ai" ? (
        <>
          <label>
            O que você quer criar?
            <textarea
              rows={4}
              maxLength={5000}
              value={prompt}
              placeholder="Crie um CRM para seguros com cliente, valor, data de renovação e três etapas…"
              onChange={(e) => {
                setPrompt(e.target.value);
                setCopied(false);
              }}
            />
          </label>
          {services.groq ? (
            <button
              className="op-primary"
              disabled={busy || prompt.trim().length < 3}
              onClick={async () => {
                error("");
                try {
                  setSpec(blueprint.parse(await infer(prompt)));
                  setMode("model");
                } catch (e) {
                  error(e);
                }
              }}
            >
              <Sparkles />
              {busy ? "Gerando…" : "Gerar estrutura com Groq"}
            </button>
          ) : (
            <p>Use seu ChatGPT ou configure o Groq no servidor para gerar aqui.</p>
          )}
          {assistant}
        </>
      ) : mode === "json" ? (
        <FieldsForm
          label="Revisar estrutura"
          busy={busy}
          error={error}
          onSubmit={async () => {
            setSpec(blueprint.parse(JSON.parse(raw.trim().replace(/^\x60{3}(?:json)?|\x60{3}$/gi, ""))));
            setMode("model");
          }}
        >
          {assistant}
          <label>
            Resposta do ChatGPT
            <textarea
              required
              rows={7}
              placeholder='{"name":"Clientes", …}'
              value={raw}
              onChange={(e) => setRaw(e.target.value)}
            />
          </label>
        </FieldsForm>
      ) : (
        <FieldsForm
          error={error}
          busy={busy}
          label={app ? "Salvar estrutura" : importing ? "Cadastrar projeto" : "Criar aplicação"}
          onSubmit={async () => {
            const clean = blueprint.parse(spec);
            if (app) {
              await save({
                kind: "extend",
                id: app.id,
                changes: {
                  name: clean.name,
                  description: clean.description,
                  fields: clean.fields.slice(app.fields.length).map((f) => ({ ...f, required: false })),
                  stages: clean.stages.slice(app.stages.length),
                },
              });
              go("apps", app.id);
            } else {
              const id = await save({ kind: "create", spec: clean, imported: importing, report: inventory });
              go(importing ? "migrations" : "apps", importing ? undefined : id);
            }
          }}
        >
          {importing && (
            <>
              <p>
                Cadastre o inventário e acompanhe a migração. Código, banco e arquivos permanecem na origem.
              </p>
              <label>
                Relatório opcional · report.json
                <input
                  type="file"
                  accept=".json"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    setInventory(undefined);
                    if (!file) return;
                    try {
                      if (file.size > 65536) throw new Error();
                      const r = report.parse(JSON.parse(await file.text()));
                      setInventory(r);
                      setSpec({ ...spec, name: r.project });
                      error("");
                    } catch {
                      error("Relatório inválido. Use o report.json gerado pela ferramenta Lovable.");
                    }
                  }}
                />
              </label>
              {inventory && (
                <p>
                  {inventory.sql} migrações · {inventory.functions} funções · {inventory.variables.length}{" "}
                  variáveis
                </p>
              )}
            </>
          )}
          {!app && (
            <label>
              Modelo por área
              <select
                value={spec.area}
                onChange={(e) =>
                  setSpec({
                    ...template(e.target.value as Spec["area"]),
                    name: spec.name,
                    description: spec.description,
                  })
                }
              >
                {options(areas)}
              </select>
            </label>
          )}
          {name}
          <label>
            Descrição
            <input
              maxLength={350}
              value={spec.description}
              placeholder="Objetivo da aplicação"
              onChange={(e) => setSpec({ ...spec, description: e.target.value })}
            />
          </label>
          {app && <p>Para preservar os registros, você pode adicionar campos opcionais e novas etapas.</p>}
          <div className="op-flex">
            <b>Campos</b>
            <small>* Obrigatório</small>
          </div>
          {spec.fields.map((f, i) => {
            const locked = Boolean(app?.fields[i]);
            return (
              <div key={i} className="op-field">
                <input
                  required
                  disabled={locked}
                  aria-label={"Campo " + (i + 1)}
                  value={f.label}
                  maxLength={40}
                  onChange={(e) => modify(i, { label: e.target.value })}
                />
                <select
                  aria-label={"Tipo " + (i + 1)}
                  disabled={locked}
                  value={f.type}
                  onChange={(e) => modify(i, { type: e.target.value as typeof f.type })}
                >
                  {options(formats)}
                </select>
                <label className="op-check">
                  <input
                    aria-label="Obrigatório"
                    type="checkbox"
                    disabled={!!app}
                    checked={f.required}
                    onChange={(e) => modify(i, { required: e.target.checked })}
                  />
                  *
                </label>
                <button
                  type="button"
                  disabled={locked || spec.fields.length === 1}
                  className="op-icon"
                  aria-label="Remover campo"
                  onClick={() => setSpec({ ...spec, fields: spec.fields.filter((_, idx) => idx !== i) })}
                >
                  <X />
                </button>
              </div>
            );
          })}
          <button
            type="button"
            className="op-link"
            disabled={spec.fields.length >= 20}
            onClick={() =>
              setSpec({ ...spec, fields: [...spec.fields, { label: "", type: "texto", required: false }] })
            }
          >
            <Plus />
            Adicionar campo
          </button>
          {app && <p>Etapas atuais · {app.stages.join(" → ")}</p>}
          <label>
            {app ? "Novas etapas" : "Etapas"} (separe com vírgula)
            <input
              value={spec.stages.slice(app?.stages.length ?? 0).join(",")}
              onChange={(e) =>
                setSpec({
                  ...spec,
                  stages: [...(app?.stages ?? []), ...(e.target.value ? e.target.value.split(",") : [])],
                })
              }
            />
          </label>
          <button
            type="button"
            className="op-link"
            onClick={() => {
              try {
                download(blueprint.parse(spec), "estrutura");
              } catch (e) {
                error(e);
              }
            }}
          >
            <Download />
            Baixar estrutura JSON
          </button>
        </FieldsForm>
      )}
    </div>
  );
}

function SearchBox({ space, go, open }: Props) {
  const [query, setQuery] = useState("");
  const match = (s: string) => s.toLowerCase().includes(query.trim().toLowerCase());
  const apps = space.apps.filter((a) => match(a.name)).slice(0, 5);
  const sections = (Object.keys(pages) as Page[]).filter((key) => match(pages[key][0]));
  const agents = query ? space.agents.filter((a) => match(a.name)) : [];
  return (
    <div className="op-stack">
      <label className="op-filter">
        <Search />
        <input
          autoFocus
          placeholder="Aplicações, agentes e páginas"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      {apps.map((app) => (
        <button key={app.id} className="op-cluster" onClick={() => go("apps", app.id)}>
          <AppIcon app={app} />
          {app.name}
        </button>
      ))}
      {agents.map((a) => (
        <button key={a.id} className="op-link" onClick={() => open("run", a.id)}>
          {a.name}
        </button>
      ))}
      {sections.map((key) => (
        <button key={key} className="op-link" onClick={() => go(key)}>
          {pages[key][0]}
        </button>
      ))}
      {!apps.length && !sections.length && !agents.length && <Empty>Nenhum resultado.</Empty>}
    </div>
  );
}
function Content(props: Props) {
  const {
    popup: { kind, id },
    services,
    busy,
    space,
    close,
    go,
    save,
    infer,
    error,
  } = props;
  const [selected, setSelected] = useState(id || (kind === "rule" ? space.apps[0]?.id : undefined));
  const [answer, setAnswer] = useState("");
  const [task, setTask] = useState("");
  const [copied, setCopied] = useState(false);
  const entry = space.entries.find((e) => e.id === id);
  const app = space.apps.find((a) => a.id === (entry?.appId ?? selected));
  const agent = space.agents.find((a) => a.id === id);
  const form = { busy, error };
  switch (kind) {
    case "search":
      return <SearchBox {...props} />;
    case "builder":
    case "edit":
    case "import":
      return <Builder {...props} />;
    case "profile":
      return (
        <div className="op-stack">
          <h2>{services.demo ? "Demonstração" : "Administrador"}</h2>
          <p>
            {services.demo
              ? "Dados fictícios. Suas alterações ficam neste navegador. Evite dados reais. A instalação com chave de administrador começa vazia e usa o banco de dados do servidor."
              : "Sessão de administração da central."}
          </p>
          <button className="op-secondary" onClick={() => go("settings")}>
            Configurações
          </button>
          {!services.demo && (
            <button
              className="op-primary"
              onClick={async () => {
                await fetch("/api/session", { method: "DELETE" });
                location.reload();
              }}
            >
              Sair
            </button>
          )}
        </div>
      );
    case "alerts":
      return (
        <div className="op-stack">
          <Events ops={props} limit={5} />
          <button className="op-link" onClick={() => go("history")}>
            Ver toda a atividade
          </button>
        </div>
      );
    case "agent":
      return (
        <FieldsForm
          {...form}
          label="Criar agente"
          onSubmit={async (d) => {
            await save({
              kind: "agent",
              spec: { name: String(d.get("name")), instructions: String(d.get("instructions")) },
            });
            close();
          }}
        >
          <label>
            Nome
            <input name="name" required maxLength={64} />
          </label>
          <label>
            Instruções
            <textarea
              required
              minLength={5}
              maxLength={1800}
              rows={6}
              name="instructions"
              placeholder="Analise o pedido e recomende os próximos passos…"
            />
          </label>
        </FieldsForm>
      );
    case "run":
      return (
        agent && (
          <FieldsForm
            {...form}
            label="Executar com Groq"
            busy={busy || !services.groq || !agent.active}
            onSubmit={async (d) => {
              setAnswer(String(await infer(String(d.get("prompt")), agent.id)));
            }}
          >
            <h2>{agent.name}</h2>
            <p>{agent.instructions}</p>
            {!agent.active ? (
              <p>Agente pausado.</p>
            ) : !services.groq ? (
              <p className="op-note">
                É preciso configurar o Groq no servidor para executar.{" "}
                <button type="button" className="op-link" onClick={() => go("integrations")}>
                  Integrações
                </button>
              </p>
            ) : (
              <p>Somente estas instruções e o texto a seguir serão enviados ao Groq.</p>
            )}
            <label>
              Tarefa
              <textarea
                name="prompt"
                minLength={3}
                maxLength={5000}
                rows={5}
                required
                value={task}
                onChange={(e) => {
                  setTask(e.target.value);
                  setCopied(false);
                }}
              />
            </label>
            <button
              className="op-link"
              type="button"
              disabled={!agent.active || task.trim().length < 3}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(agent.instructions + "\n\n" + task);
                  setCopied(true);
                } catch {
                  error("Selecione e copie as instruções e a tarefa manualmente.");
                }
              }}
            >
              <Copy />
              {copied ? "Cole o pedido no seu ChatGPT" : "Copiar tarefa para o ChatGPT"}
            </button>
            {answer && <div className="op-note op-output">{answer}</div>}
          </FieldsForm>
        )
      );
    case "budget":
    case "price":
      return (
        <FieldsForm
          {...form}
          label="Salvar valor"
          onSubmit={async (d) => {
            const amount = Number(d.get("amount"));
            await save(app ? { kind: "price", id: app.id, monthly: amount } : { kind: "budget", amount });
            close();
          }}
        >
          <label>
            {app?.name || "Orçamento da central"} (€)
            <input
              name="amount"
              type="number"
              step=".01"
              min={0}
              required
              max={10000000}
              defaultValue={app?.monthly ?? space.budget}
            />
          </label>
          {!app && <p>O orçamento é uma referência para alertas. Use zero para desativar.</p>}
        </FieldsForm>
      );
    case "remove":
      return (
        app &&
        entry && (
          <FieldsForm
            {...form}
            label="Confirmar exclusão"
            onSubmit={async () => {
              await save({ kind: "remove", id: entry.id });
              close();
            }}
          >
            <p>O registro “{summarize(entry, app)}” será excluído permanentemente.</p>
          </FieldsForm>
        )
      );
    case "rule":
      return !app ? (
        <button className="op-link" onClick={() => go("apps")}>
          Crie uma aplicação para começar.
        </button>
      ) : (
        <FieldsForm
          {...form}
          label="Salvar automação"
          onSubmit={async (d) => {
            await save({
              kind: "rule",
              spec: {
                appId: app.id,
                name: String(d.get("name")),
                field: String(d.get("field")),
                contains: String(d.get("contains")),
                stage: String(d.get("stage")),
              },
            });
            close();
          }}
        >
          <label>
            Nome
            <input name="name" required maxLength={64} />
          </label>
          <label>
            Ao criar um registro em
            <select value={selected} onChange={(e) => setSelected(e.target.value)}>
              {space.apps.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Se o campo
            <select key={app.id} name="field">
              {options(app.fields.map((f) => f.label))}
            </select>
          </label>
          <label>
            Contiver
            <input name="contains" required maxLength={150} />
          </label>
          <label>
            Mover para
            <select key={app.id} name="stage">
              {options(app.stages)}
            </select>
          </label>
        </FieldsForm>
      );
    case "record":
      return (
        app && (
          <FieldsForm
            {...form}
            label="Salvar registro"
            onSubmit={async (d) => {
              const values = Object.fromEntries(
                app.fields.map((f, i) => [f.label, String(d.get("field" + i))]),
              );
              await save({
                kind: "save",
                id: entry?.id,
                entry: { appId: app.id, stage: String(d.get("stage")), values },
              });
              close();
            }}
          >
            <h2>{app.name}</h2>
            {app.fields.map((f, i) => (
              <label key={f.label}>
                {f.label}
                {f.required ? " *" : ""}
                <input
                  name={"field" + i}
                  required={f.required}
                  maxLength={1000}
                  defaultValue={entry?.values[f.label] ?? ""}
                  type={f.type === "data" ? "date" : f.type === "email" ? "email" : "text"}
                  inputMode={f.type === "número" ? "decimal" : undefined}
                />
              </label>
            ))}
            <label>
              Etapa
              <select name="stage" defaultValue={entry?.stage}>
                {options(app.stages)}
              </select>
            </label>
          </FieldsForm>
        )
      );
  }
}
export function Forms(props: FormProps) {
  const [error, setError] = useState("");
  function reportError(e: unknown) {
    if (e instanceof z.ZodError)
      setError("Confira os campos, tipos e etapas. Use nomes distintos e pelo menos duas etapas.");
    else if (e instanceof SyntaxError) setError("Cole apenas o objeto JSON gerado pelo ChatGPT.");
    else setError(e instanceof Error ? e.message : String(e));
  }
  return (
    <>
      <Content {...props} error={reportError} />
      {error && <p role="alert">{error}</p>}
    </>
  );
}
