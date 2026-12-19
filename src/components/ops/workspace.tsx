import Link from "next/link";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Bot,
  Braces,
  Check,
  ChevronRight,
  Download,
  FileText,
  ListFilter,
  Pencil,
  Play,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Workflow,
} from "lucide-react";
import { areas, isoDay, locationName, steps, type Command } from "@/lib/ops/model";
import { AppIcon, Empty, money, number, Switch, Tag, when, type Ops, type Page } from "./ui";
import { AppTable, metrics } from "./overview";

type View = Ops & { page: Page; id: string; busy: boolean; submit: (cmd: Command) => void };

export function download(data: unknown, name: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function Applications(ops: View) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const app = ops.space.apps.find((a) => a.id === ops.id);
  const match = (s: string) => s.toLowerCase().includes(query.trim().toLowerCase());
  const apps = ops.space.apps.filter((a) => match(a.name) && (!filter || a.area === filter));
  const records = ops.space.entries.filter(
    (e) => e.appId === ops.id && match(Object.values(e.values).join(" ")) && (!filter || e.stage === filter),
  );
  return (
    <>
      <div className="op-flex op-wrap">
        <div className="op-actions">
          {app && (
            <button className="op-icon" aria-label="Todas as aplicações" onClick={() => ops.go("apps")}>
              <ArrowLeft />
            </button>
          )}
          <label className="op-filter">
            <Search />
            <input
              placeholder={app ? "Pesquisar registros" : "Pesquisar aplicações"}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <label className="op-filter">
            <ListFilter />
            <select aria-label="Filtrar" value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">{app ? "Todas as etapas" : "Todas as áreas"}</option>
              {(app?.stages ?? areas).map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        </div>
        {app ? (
          <div className="op-actions">
            <button className="op-secondary" onClick={() => ops.open("edit", app.id)}>
              <Pencil />
              Estrutura
            </button>
            <button
              className="op-secondary"
              disabled={!records.length}
              onClick={() => download(records, "registros")}
            >
              <Download />
              Exportar
            </button>
          </div>
        ) : (
          <button className="op-secondary" onClick={() => ops.open("builder", "json")}>
            <Braces />
            Importar do ChatGPT
          </button>
        )}
      </div>
      {!app ? (
        <AppTable ops={ops} apps={apps} />
      ) : (
        <section className="op-card op-list">
          <header className="op-flex">
            <h2>Registros · {records.length}</h2>
            <button className="op-link" onClick={() => ops.open("rule", app.id)}>
              <Plus /> Automação
            </button>
          </header>
          {!records.length ? (
            <Empty>
              {filter || query ? "Nenhum resultado para este filtro." : "Use Novo registro para começar."}
            </Empty>
          ) : (
            <div className="op-scroll">
              <table>
                <thead>
                  <tr>
                    {app.fields.map((f) => (
                      <th key={f.label}>{f.label}</th>
                    ))}
                    <th>Etapa</th>
                    <th>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((e) => (
                    <tr key={e.id}>
                      {app.fields.map((f) => (
                        <td key={f.label}>{e.values[f.label] || "—"}</td>
                      ))}
                      <td>
                        <Tag tone="blue">{e.stage}</Tag>
                      </td>
                      <td>
                        <div className="op-actions">
                          <button
                            className="op-icon"
                            aria-label="Editar registro"
                            onClick={() => ops.open("record", e.id)}
                          >
                            <Pencil />
                          </button>
                          <button
                            className="op-icon"
                            aria-label="Excluir registro"
                            onClick={() => ops.open("remove", e.id)}
                          >
                            <Trash2 />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </>
  );
}

function Migrations({ space, busy, submit, go }: View) {
  const projects = space.apps.toSorted((a, b) => a.step - b.step);
  return (
    <>
      <div className="op-card op-pad op-stack">
        <h2>Preparar um projeto Lovable</h2>
        <p>
          Exporte o projeto pelo GitHub e execute o comando abaixo na pasta do AI Ops. Importe o arquivo{" "}
          <code>report.json</code> gerado ou cadastre a aplicação manualmente. As etapas são confirmações da
          sua equipe.
        </p>
        <code>npm run lovable -- ../meu-projeto ./migration-export</code>
      </div>
      {!projects.length && <Empty>Nenhum projeto cadastrado.</Empty>}
      {projects.map((app) => (
        <details key={app.id} className="op-card op-project">
          <summary className="op-flex">
            <span className="op-cluster">
              <AppIcon app={app} />
              {app.name}
            </span>
            <span className="op-actions">
              {locationName(app)} · {app.step}/{steps.length}
              <ChevronRight />
            </span>
          </summary>
          <div className="op-pad op-stack">
            {app.report && (
              <p>
                {app.report.vite ? "Vite" : "Build personalizado"} · {app.report.sql} migrações SQL ·{" "}
                {app.report.functions} funções · {app.report.docker ? "Dockerfile gerado" : "Revisar build"}
                <br />
                Variáveis detectadas · {app.report.variables.join(", ") || "nenhuma"}
              </p>
            )}
            {steps.map((step, i) => (
              <label className="op-check" key={step}>
                <input
                  type="checkbox"
                  checked={app.step > i}
                  disabled={busy || (i !== app.step && i !== app.step - 1)}
                  onChange={() => submit({ kind: "migrate", id: app.id, step: app.step === i ? i + 1 : i })}
                />
                {step}
              </label>
            ))}
            <button className="op-link" onClick={() => go("apps", app.id)}>
              Abrir aplicação <ChevronRight />
            </button>
          </div>
        </details>
      ))}
    </>
  );
}

function Costs(ops: View) {
  const { space, open } = ops;
  const { current, monthly, perApp } = metrics(ops);
  const month = isoDay(ops.now).slice(0, 7);
  const projected =
    monthly + space.usage.filter((u) => u.day.startsWith(month)).reduce((acc, u) => acc + u.euros, 0);
  const budget = space.budget;
  const calls = perApp("studio");
  const [discount, setDiscount] = useState(15);
  const largest = space.apps.toSorted((a, b) => b.monthly - a.monthly)[0];
  return (
    <>
      <div className="op-cards">
        {[
          ["Infraestrutura mensal", money(monthly)],
          ["Estimativa do período", money(current.reduce((n, d) => n + d.cost, 0))],
          ["Orçamento mensal", budget ? money(budget) : "Não definido"],
        ].map(([label, amount]) => (
          <div key={label} className="op-card op-pad">
            <p>{label}</p>
            <h1>{amount}</h1>
          </div>
        ))}
      </div>
      <div className="op-card op-pad op-stack">
        <h2>Uso do orçamento</h2>
        {budget > 0 && <progress max={budget} value={projected} />}
        <p>
          {money(projected)} em despesas fixas e IA consumida no mês.{" "}
          {budget > 0 &&
            (projected > budget
              ? "Orçamento excedido em " + money(projected - budget)
              : "Saldo disponível de " + money(budget - projected))}
        </p>
        <p>
          O período soma custos mensais divididos por 30 desde o cadastro e uso de IA da central. As tarifas
          por milhão de tokens são definidas no servidor. Sem tarifa, o consumo é registrado sem valor. O
          módulo de faturas tem cobrança separada.
        </p>
      </div>
      {largest?.monthly > 0 && (
        <div className="op-card op-pad op-stack">
          <h2>Simular economia</h2>
          <p>
            {largest.name} tem o maior custo fixo, {money(largest.monthly)} por mês. Uma redução de {discount}
            % economizaria <b>{money((largest.monthly * discount) / 100)} por mês</b> ou{" "}
            {money((largest.monthly * discount * 12) / 100)} por ano.
          </p>
          <input
            type="range"
            min={0}
            max={100}
            value={discount}
            onChange={(e) => setDiscount(Number(e.target.value))}
            aria-label="Redução percentual simulada"
          />
        </div>
      )}
      <div className="op-card op-list">
        <div className="op-scroll">
          <table>
            <thead>
              <tr>
                <th>Serviço</th>
                <th>Mensal</th>
                <th>Tokens no período</th>
                <th>IA estimada</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {[...space.apps, null].map((app) => {
                const usage = app ? perApp(app.id) : calls;
                return (
                  <tr key={app?.id ?? "studio"}>
                    <td>{app?.name ?? "Agentes e criação com IA"}</td>
                    <td>{app ? money(app.monthly) : "—"}</td>
                    <td>{number(usage.reduce((n, u) => n + u.tokens, 0))}</td>
                    <td>
                      {money(
                        usage.reduce((n, u) => n + u.euros, 0),
                        4,
                      )}
                    </td>
                    <td>
                      {app && (
                        <button
                          className="op-icon"
                          aria-label={"Editar custo de " + app.name}
                          onClick={() => open("price", app.id)}
                        >
                          <Pencil />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

export function Events({ ops, limit = 100 }: { ops: Ops; limit?: number }) {
  return (
    <div className="op-stack">
      {ops.space.events.slice(0, limit).map((e, i) => (
        <div key={i} className="op-event">
          <i className="op-tile green">
            <Check />
          </i>
          <div>
            {e.message}
            <p>
              {e.source} · {when(e.time)}
            </p>
          </div>
        </div>
      ))}
      {!ops.space.events.length && <Empty>Nenhuma atividade registrada.</Empty>}
    </div>
  );
}

function Connections({ services, open, page }: View) {
  const rows = [
    [
      "ChatGPT Actions",
      "OPS_CHATGPT_KEY",
      "Crie aplicações e acrescente campos e etapas usando um GPT personalizado.",
      services.chatgpt,
    ],
    [
      "API de registros",
      "OPS_INGEST_KEY",
      "Receba novos registros em POST /api/v1/records com autenticação Bearer.",
      services.ingest,
    ],
    ["Groq", "GROQ_API_KEY", "Gere estruturas e execute agentes de texto sob demanda.", services.groq],
    [
      "Documentos",
      "SUPABASE_URL · SUPABASE_SECRET_KEY · GROQ_API_KEY",
      "Processe faturas com a base de dados da V1.",
      services.documents,
    ],
  ] as const;
  return (
    <>
      {page === "settings" ? (
        <div className="op-card op-pad op-stack">
          <h2>Ambiente</h2>
          <p>
            {services.demo
              ? "Demonstração com dados fictícios salvos apenas neste navegador. Evite dados reais. Para usar SQLite, configure OPS_ADMIN_KEY no servidor com pelo menos 32 caracteres aleatórios."
              : "Servidor próprio com SQLite. As chaves e as tarifas são configuradas no ambiente do servidor."}
          </p>
          <button className="op-link" onClick={() => open("profile")}>
            Minha conta <ChevronRight />
          </button>
        </div>
      ) : (
        <div className="op-card op-pad op-stack">
          <h2>Crie aplicações com o seu ChatGPT</h2>
          <p>
            Use uma descrição em português e importe a estrutura gerada. Para criação direta, configure a API
            da sua instalação HTTPS nas Ações do GPT.
          </p>
          <div className="op-actions">
            <button className="op-secondary" onClick={() => open("builder", "json")}>
              <Braces />
              Importar JSON
            </button>
            <a className="op-secondary" href="/chatgpt.openapi.json" download>
              <Download />
              OpenAPI
            </a>
            <a className="op-link" href="/chatgpt.md" download>
              Guia de conexão <Download />
            </a>
          </div>
        </div>
      )}
      {rows.map(([name, env, desc, active]) => (
        <div className="op-card op-pad op-stack" key={name}>
          <div className="op-flex">
            <h2>{name}</h2>
            <Tag tone={active ? "green" : "gray"}>{active ? "Configurado" : "Não configurado"}</Tag>
          </div>
          <p>{desc}</p>
          <code>{env}</code>
        </div>
      ))}
    </>
  );
}

export function Workspace(ops: View) {
  const { page, space, busy, submit, open, services, go } = ops;
  switch (page) {
    case "apps":
      return <Applications key={ops.id} {...ops} />;
    case "migrations":
      return <Migrations {...ops} />;
    case "costs":
      return <Costs {...ops} />;
    case "history":
      return (
        <section className="op-card op-pad">
          <Events ops={ops} />
        </section>
      );
    case "agents":
    case "rules": {
      const list = space[page];
      return (
        <>
          {page === "agents" && !services.groq && (
            <p className="op-note">
              Você pode preparar os agentes. Para executar tarefas, configure o Groq em{" "}
              <button className="op-link" onClick={() => go("integrations")}>
                Integrações
              </button>
              .
            </p>
          )}
          <div className="op-cards">
            {list.map((item) => (
              <div className="op-card op-pad op-stack" key={item.id}>
                <div className="op-flex">
                  <i className="op-tile purple">{"instructions" in item ? <Bot /> : <Workflow />}</i>
                  <Switch
                    active={item.active}
                    disabled={busy}
                    onClick={() => submit({ kind: "toggle", group: page, id: item.id })}
                  />
                </div>
                <h2>{item.name}</h2>
                {"instructions" in item ? (
                  <>
                    <p>{item.instructions}</p>
                    <button className="op-link" disabled={!item.active} onClick={() => open("run", item.id)}>
                      <Play />
                      Executar agente
                    </button>
                  </>
                ) : (
                  <>
                    <p>
                      Quando “{item.field}” contém “{item.contains}”, mover para “{item.stage}”.
                    </p>
                    <button className="op-link" onClick={() => go("apps", item.appId)}>
                      {space.apps.find((a) => a.id === item.appId)?.name}
                      <ChevronRight />
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>
          {!list.length && (
            <Empty>
              {page === "agents"
                ? "Crie o primeiro agente para começar."
                : "Crie uma regra para automatizar a entrada de registros."}
            </Empty>
          )}
        </>
      );
    }
    case "documents":
      return (
        <>
          {!services.documents && (
            <p className="op-note">
              O processamento da V1 requer Supabase e Groq.{" "}
              <button className="op-link" onClick={() => go("integrations")}>
                Ver configuração
              </button>
            </p>
          )}
          <div className="op-cards">
            {(
              [
                ["/process", "Processar documento", FileText],
                ["/dashboard", "Painel de faturas", Workflow],
                ["/workflows", "Histórico documental", Search],
                ["/suppliers", "Fornecedores", ShieldCheck],
              ] as const
            ).map(([url, name, Icon]) => (
              <Link key={url} className="op-card op-pad op-flex" href={url}>
                <span className="op-cluster">
                  <i className="op-tile blue">
                    <Icon />
                  </i>
                  {name}
                </span>
                <ArrowUpRight />
              </Link>
            ))}
          </div>
        </>
      );
    case "integrations":
    case "settings":
      return <Connections {...ops} />;
  }
}
