import {
  Activity,
  ArrowLeftRight,
  Bot,
  Boxes,
  ChartPie,
  FileText,
  Headset,
  LayoutGrid,
  Plug,
  RadioTower,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
  Workflow,
  Zap,
  FolderKanban,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import type { App, Command, Entry, Services, Space, Spec } from "@/lib/ops/model";

export const pages = {
  home: ["Visão geral", LayoutGrid],
  apps: ["Aplicações", Boxes],
  agents: ["Agentes de IA", Bot],
  rules: ["Automações", Workflow],
  migrations: ["Migrações", ArrowLeftRight],
  documents: ["Documentos", FileText],
  integrations: ["Integrações", Plug],
  costs: ["Custos", ChartPie],
  history: ["Atividade", Activity],
  settings: ["Configurações", Settings],
} satisfies Record<string, [string, LucideIcon]>;
export type Page = keyof typeof pages;
export type Modal =
  | "builder"
  | "search"
  | "record"
  | "agent"
  | "rule"
  | "run"
  | "import"
  | "edit"
  | "profile"
  | "alerts"
  | "budget"
  | "price"
  | "remove";
export type Popup = { kind: Modal; id?: string };
export type Ops = {
  space: Space;
  services: Services;
  days: number;
  now: number;
  go: (page: Page, id?: string) => void;
  open: (kind: Modal, id?: string) => void;
};
export type FormProps = Ops & {
  popup: Popup;
  close: () => void;
  busy: boolean;
  save: (action: Command) => Promise<string>;
  infer: (prompt: string, agentId?: string) => Promise<string | Spec>;
};
const appIcons: Record<App["area"], [LucideIcon, string]> = {
  CRM: [Users, "blue"],
  Energia: [Zap, "orange"],
  Telecomunicações: [RadioTower, "purple"],
  Seguros: [ShieldCheck, "green"],
  "Contact center": [Headset, "red"],
  Documentos: [FileText, "blue"],
  Operações: [FolderKanban, "purple"],
  Financeiro: [Wallet, "green"],
  Outros: [Boxes, "blue"],
};
export function AppIcon({ app }: { app: App }) {
  const [Glyph, color] = appIcons[app.area];
  return (
    <i className={"op-tile " + color}>
      <Glyph />
    </i>
  );
}
export function summarize(entry: Entry, app: App) {
  return entry.values[app.fields[0].label] || Object.values(entry.values).find(Boolean) || "Registro";
}
export const number = (n: number) => n.toLocaleString("pt-BR");
export const money = (n: number, precision = 2) =>
  "€ " + n.toLocaleString("pt-BR", { minimumFractionDigits: precision, maximumFractionDigits: precision });
export const when = (time: number) =>
  new Date(time).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
export function Dialog({
  title,
  children,
  close,
  busy = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      className="op-dialog"
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      onClick={(e) => {
        if (!busy && e.target === ref.current) close();
      }}
    >
      <div>
        <header className="op-flex">
          <h2>{title}</h2>
          <button className="op-icon" aria-label="Fechar" disabled={busy} onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return <div className="op-empty">{children}</div>;
}
export function Tag({ children, tone = "green" }: { children: ReactNode; tone?: string }) {
  return (
    <span className={"op-tag " + tone}>
      <i />
      {children}
    </span>
  );
}
export function Switch({
  active,
  onClick,
  disabled,
}: {
  active: boolean;
  onClick: () => void;
  disabled: boolean;
}) {
  return (
    <button
      role="switch"
      aria-label="Ativar ou pausar"
      aria-checked={active}
      disabled={disabled}
      onClick={onClick}
      className="op-switch"
    >
      <span />
    </button>
  );
}
