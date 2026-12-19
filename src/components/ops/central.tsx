"use client";

import {
  Bell,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  KeyRound,
  Menu,
  PanelLeft,
  Plus,
  Search,
  X,
  ChevronsUpDown,
  FlaskConical,
  Sparkles,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { apply, type Command, type Services, type Space } from "@/lib/ops/model";
import { Dialog, pages, type Ops, type Page, type Popup } from "./ui";
import { Overview } from "./overview";
import { Workspace } from "./workspace";
import { Forms, titles } from "./forms";

const storeKey = "aiops-sample-v1";
const descriptions: Record<Page, string> = {
  home: "Acompanhe o desempenho do seu ecossistema de aplicações.",
  apps: "Crie aplicações e gerencie os registros de cada área.",
  migrations: "Acompanhe a transferência do Lovable para sua infraestrutura.",
  agents: "Configure instruções e execute tarefas sob demanda.",
  rules: "Direcione novos registros para a etapa certa. A primeira regra compatível tem prioridade.",
  documents: "Processe faturas e e-mails e acompanhe as decisões financeiras.",
  integrations: "Conecte o ChatGPT, APIs e serviços à central.",
  history: "Confira as 100 alterações e execuções mais recentes em UTC.",
  costs: "Compare os gastos de infraestrutura e o consumo de IA da central.",
  settings: "Gerencie o ambiente e consulte o estado dos serviços.",
};
const actions = {
  home: ["Nova aplicação", "builder"],
  apps: ["Nova aplicação", "builder"],
  agents: ["Novo agente", "agent"],
  rules: ["Nova automação", "rule"],
  migrations: ["Importar projeto", "import"],
  costs: ["Orçamento", "budget"],
} as const;

function Brand() {
  return (
    <div className="op-brand">
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <path d="M17 1a3 3 0 0 1 2 0l16 8.5-17 9L1 9.5z" fill="#2963ff" />
        <path d="M1 14l17 9 17-9v6l-17 9-17-9z" fill="#6797ff" />
        <path d="M1 23.5l17 9 17-9V27l-17 9-17-9z" fill="#2352e5" />
      </svg>
      AI Ops
    </div>
  );
}
export function Login() {
  const [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      const result = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(e.currentTarget))),
      });
      if (result.ok) location.reload();
      else setError((await result.json()).error);
    } catch {
      setError("Não foi possível acessar a central.");
    }
  }
  return (
    <main className="ops op-login">
      <form onSubmit={submit} className="op-card op-stack">
        <Brand />
        <h1>Central de operações</h1>
        <label>
          Chave de acesso
          <input name="key" type="password" required autoComplete="current-password" />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="op-primary">
          <KeyRound /> Entrar
        </button>
      </form>
    </main>
  );
}
type Props = { initial: Space; services: Services; now: number };
export function Central({ initial, services, now }: Props) {
  const [space, setSpace] = useState(initial);
  const [page, setPage] = useState<Page>("home");
  const [id, setId] = useState("");
  const [popup, setPopup] = useState<Popup | null>(null);
  const [mobile, setMobile] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [days, setDays] = useState(14);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [read, setRead] = useState(-1);
  const [clock, setClock] = useState(now);
  useEffect(() => {
    function refresh() {
      if (services.demo) {
        const saved = localStorage.getItem(storeKey);
        if (saved) {
          try {
            setSpace(JSON.parse(saved));
          } catch {
            setMessage("Os dados locais não puderam ser lidos.");
          }
        }
      } else {
        fetch("/api/ops", { cache: "no-store" })
          .then(async (r) => {
            if (r.status === 401) location.reload();
            if (r.ok) {
              const data = await r.json();
              setSpace((s) => (s.revision < data.state.revision ? data.state : s));
            }
          })
          .catch(() => setMessage("Não foi possível sincronizar os dados."));
      }
      setClock(Date.now());
    }
    function route() {
      const [next, item] = location.hash.slice(1).split("/");
      setPage(Object.hasOwn(pages, next) ? (next as Page) : "home");
      setId(item || "");
      setMobile(false);
      setPopup(null);
      window.scrollTo(0, 0);
    }
    function key(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPopup((current) => current ?? { kind: "search" });
      }
      if (e.key === "Escape") setMobile(false);
    }
    route();
    refresh();
    window.addEventListener("hashchange", route);
    window.addEventListener("keydown", key);
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    const interval = setInterval(refresh, 60000);
    return () => {
      window.removeEventListener("hashchange", route);
      window.removeEventListener("keydown", key);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
      clearInterval(interval);
    };
  }, [services.demo]);
  useEffect(() => {
    if (!message) return;
    const timeout = setTimeout(() => setMessage(""), 4000);
    return () => clearTimeout(timeout);
  }, [message]);

  const ops: Ops = {
    space,
    days,
    services,
    now: clock,
    open: (kind, id) => {
      setMobile(false);
      setPopup({ kind, id });
      if (kind === "alerts") setRead(space.revision);
    },
    go: (view, item) => {
      setPopup(null);
      setMobile(false);
      const hash = "#" + view + (item ? "/" + item : "");
      if (window.location.hash !== hash) window.history.pushState(null, "", hash);
      setPage(view);
      setId(item || "");
      window.scrollTo(0, 0);
    },
  };
  async function dispatch(action: Command | { kind: "infer"; prompt: string; agentId?: string }) {
    setBusy(true);
    try {
      let state: Space, result;
      if (services.demo) {
        if (action.kind === "infer") throw new Error("Conecte o Groq para executar.");
        state = structuredClone(space);
        result = apply(state, action, "Demonstração");
        localStorage.setItem(storeKey, JSON.stringify(state));
      } else {
        const r = await fetch("/api/ops", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, revision: space.revision }),
        });
        if (r.status === 401) location.reload();
        const data = await r.json();
        if (!r.ok) throw new Error(data.error);
        state = data.state;
        result = data.result;
      }
      setSpace(state);
      setClock(Date.now());
      if (action.kind !== "infer") setMessage(state.events[0].message);
      return result;
    } finally {
      setBusy(false);
    }
  }
  const current = page === "apps" && space.apps.find((a) => a.id === id);
  const action = page in actions ? actions[page as keyof typeof actions] : undefined;
  function nav(key: Page) {
    const [label, Icon] = pages[key];
    return (
      <button
        key={key}
        className="op-nav"
        title={label}
        aria-current={page === key ? "page" : undefined}
        onClick={() => ops.go(key)}
      >
        <Icon />
        <span>{label}</span>
      </button>
    );
  }
  return (
    <div className={"ops" + (mobile ? " op-open" : "") + (collapsed ? " op-collapsed" : "")}>
      {mobile && <button className="op-shade" onClick={() => setMobile(false)} aria-label="Fechar menu" />}
      <aside className="op-sidebar">
        <div className="op-logo">
          <button onClick={() => ops.go("home")}>
            <Brand />
          </button>
          <button className="op-icon op-mobile" onClick={() => setMobile(false)} aria-label="Fechar">
            <X />
          </button>
        </div>
        <nav aria-label="Menu principal">
          <p>Plataforma</p>
          {nav("home")}
          {nav("apps")}
          {nav("agents")}
          {nav("rules")}
          {nav("migrations")}
          <p>Gestão</p>
          {nav("documents")}
          {nav("integrations")}
          {nav("costs")}
          {nav("history")}
        </nav>
        <div className="op-bottom">
          <button className="op-nav op-build" title="Criar com IA" onClick={() => ops.open("builder", "ai")}>
            <Sparkles />
            <span>Criar com IA</span>
          </button>
          {nav("settings")}
          <button className="op-person" onClick={() => ops.open("profile")} aria-label="Minha conta">
            <b>{services.demo ? "ED" : "AD"}</b>
            <span>
              {services.demo ? "Equipe Demo" : "Administrador"}
              <small>{services.demo ? "Administrador" : "Servidor próprio"}</small>
            </span>
            <ChevronsUpDown />
          </button>
        </div>
      </aside>
      <div className="op-screen">
        <header className="op-top">
          <div className="op-crumb">
            <button className="op-icon op-mobile" onClick={() => setMobile(true)} aria-label="Abrir menu">
              <Menu />
            </button>
            <button
              className="op-icon op-desktop"
              onClick={() => setCollapsed(!collapsed)}
              aria-label="Alternar menu"
            >
              <PanelLeft />
            </button>
            <i />
            <span>Workspace</span>
            <ChevronRight />
            <button onClick={() => ops.go(page)}>{pages[page][0]}</button>
          </div>
          <div className="op-tools">
            <button className="op-search" onClick={() => ops.open("search")} aria-label="Pesquisar">
              <Search />
              <span>Pesquisar...</span>
              <kbd>⌘ K</kbd>
            </button>
            <button className="op-icon op-bell" onClick={() => ops.open("alerts")} aria-label="Notificações">
              <Bell />
              {read < space.revision && space.events.length > 0 && <i />}
            </button>
          </div>
        </header>
        <main className="op-content">
          <div className="op-heading">
            <div>
              <h1>
                {current ? current.name : pages[page][0]}
                {services.demo && page === "home" && (
                  <button
                    className="op-demo"
                    title="Sobre esta demonstração"
                    onClick={() => ops.open("profile")}
                  >
                    <FlaskConical />
                    Demonstração
                  </button>
                )}
              </h1>
              <p>{current ? current.description || current.area : descriptions[page]}</p>
            </div>
            <div className="op-actions">
              {["home", "costs"].includes(page) || (page === "apps" && !current) ? (
                <label className="op-period">
                  <CalendarDays />
                  <select aria-label="Período" value={days} onChange={(e) => setDays(Number(e.target.value))}>
                    {[7, 14, 30].map((d) => (
                      <option key={d} value={d}>
                        Últimos {d} dias
                      </option>
                    ))}
                  </select>
                  <ChevronDown />
                </label>
              ) : null}
              {current ? (
                <button className="op-primary" onClick={() => ops.open("record", current.id)}>
                  <Plus />
                  Novo registro
                </button>
              ) : (
                action && (
                  <button className="op-primary" onClick={() => ops.open(action[1])}>
                    <Plus />
                    {action[0]}
                  </button>
                )
              )}
            </div>
          </div>
          {page === "home" ? (
            <Overview {...ops} />
          ) : (
            <Workspace
              {...ops}
              page={page}
              id={id}
              busy={busy}
              submit={(cmd) => dispatch(cmd).catch((err) => setMessage(err.message))}
            />
          )}
        </main>
      </div>
      {popup && (
        <Dialog key={popup.kind} title={titles[popup.kind]} busy={busy} close={() => setPopup(null)}>
          <Forms
            {...ops}
            popup={popup}
            close={() => setPopup(null)}
            busy={busy}
            save={dispatch}
            infer={(prompt, agentId) => dispatch({ kind: "infer", prompt, agentId })}
          />
        </Dialog>
      )}
      {message && !popup && (
        <div role="status" className="op-toast">
          {message}
        </div>
      )}
    </div>
  );
}
