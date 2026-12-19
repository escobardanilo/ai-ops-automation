import { useId, useState } from "react";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bot,
  Boxes,
  ChevronRight,
  Cloud,
  Heart,
  Server,
  Wallet,
  Workflow,
} from "lucide-react";
import { dayMs, isoDay, locationName, steps, type App } from "@/lib/ops/model";
import { AppIcon, Empty, money, number, Tag, type Ops } from "./ui";

export function metrics({ space, days, now }: Ops) {
  const monthly = space.apps.reduce((acc, a) => acc + a.monthly, 0);
  const series = Array.from({ length: days * 2 }, (_, i) => {
    const t = now - (days * 2 - i - 1) * dayMs;
    const day = isoDay(t);
    const usage = space.usage.filter((u) => u.day === day);
    const runs = usage.reduce((n, u) => n + u.runs, 0);
    const ai = usage.reduce((n, u) => n + u.ai, 0);
    const apps = space.apps.filter((a) => isoDay(a.created) <= day);
    const agents = space.agents.filter((a) => a.active && isoDay(a.created) <= day);
    const hosting = apps.reduce((sum, a) => sum + a.monthly / 30, 0);
    return {
      t,
      day,
      runs,
      ai,
      total: runs + ai,
      apps: apps.length,
      agents: agents.length,
      cost: hosting + usage.reduce((n, u) => n + u.euros, 0),
    };
  });
  const current = series.slice(days);
  const previous = series.slice(0, days);
  const perApp = (id: string) => space.usage.filter((u) => u.day >= current[0].day && u.appId === id);
  return { current, previous, monthly, perApp };
}

// Monotone cubic segments give each data point its exact value without overshooting extrema.
function curve(values: number[], width: number, height: number, ceiling: number, floor = 0) {
  const dx = width / Math.max(1, values.length - 1);
  const ys = values.map((v) => height - ((v - floor) / (ceiling - floor || 1)) * (height - 2));
  const slopes = ys.map((v, i) => {
    const l = v - ys[i - 1],
      r = ys[i + 1] - v;
    return l * r > 0 ? (2 * l * r) / (l + r) : 0;
  });
  return ys.reduce(
    (path, y, i) =>
      i
        ? path +
          ` C${(i - 0.64) * dx},${ys[i - 1] + slopes[i - 1] * 0.36} ${(i - 0.36) * dx},${y - slopes[i] * 0.36} ${i * dx},${y}`
        : "M0," + y,
    "",
  );
}
function Line({
  values,
  max,
  mini,
  color,
}: {
  values: number[];
  max: number;
  mini?: boolean;
  color: string;
}) {
  const id = useId().replaceAll(":", "");
  const width = mini ? 100 : 600,
    height = mini ? 40 : 200;
  const path = curve(values, width, height, max, mini ? Math.min(...values) * 0.95 : 0);
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className={mini ? "op-mini" : "op-line"}
    >
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={mini ? ".22" : ".17"} />
          <stop offset="100%" stopColor={color} stopOpacity=".005" />
        </linearGradient>
      </defs>
      <path d={path + " V" + height + " H0 Z"} fill={"url(#" + id + ")"} />
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeLinecap="round"
        strokeWidth={mini ? 1.8 : 2.5}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
type Series = ReturnType<typeof metrics>["current"];
const colors = ["#2963f6", "#8954f5", "#0ab487", "#f28a27"];
function Indicators({ current, previous, go }: { current: Series; previous: Series; go: Ops["go"] }) {
  const cards = [
    ["Aplicações", "apps", Boxes, "blue", "apps"],
    ["Agentes ativos", "agents", Bot, "purple", "agents"],
    ["Execuções", "total", Workflow, "green", "history"],
    ["Custo estimado", "cost", Wallet, "orange", "costs"],
  ] as const;
  return (
    <section className="op-metrics">
      {cards.map(([label, key, Icon, tone, dest], i) => {
        const total = (list: Series) =>
          i < 2 ? list[list.length - 1][key] : list.reduce((n, d) => n + d[key], 0);
        const amount = total(current),
          before = total(previous);
        const diff = amount - before;
        const good = i === 3 ? diff <= 0 : diff >= 0;
        const data = current.map((v) => v[key]);
        const change =
          i < 2
            ? (diff > 0 ? "+" : "") + diff
            : !before
              ? "—"
              : (Math.abs(diff / before) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%";
        return (
          <button key={key} className="op-card op-kpi" onClick={() => go(dest)}>
            <span className="op-cluster">
              <i className={"op-tile " + tone}>
                <Icon />
              </i>
              {label}
            </span>
            <strong>{i === 3 ? money(amount) : number(amount)}</strong>
            <span className="op-delta">
              <b className={!diff || change === "—" ? "gray" : good ? "green" : "red"}>
                {i >= 2 && before > 0 && diff !== 0 && (diff > 0 ? <ArrowUpRight /> : <ArrowDownRight />)}
                {change}
              </b>{" "}
              {i < 2 ? "no período" : "vs. anterior"}
            </span>
            <Line mini values={data} max={Math.max(...data)} color={colors[i]} />
          </button>
        );
      })}
    </section>
  );
}
const dayText = (t: number) =>
  new Date(t)
    .toLocaleDateString("pt-BR", { day: "2-digit", month: "short", timeZone: "UTC" })
    .replace(" de ", " ")
    .replace(".", "");
function ActivityChart({ data }: { data: Series }) {
  const [cursor, setCursor] = useState<number | null>(null);
  const [shown, setShown] = useState([true, true]);
  const sets = [data.map((d) => d.runs), data.map((d) => d.ai)];
  const peak = Math.max(4, ...sets.flatMap((s, i) => (shown[i] ? s : [])));
  const unit = Math.pow(10, Math.floor(Math.log10(peak / 4)));
  const max = Math.ceil(peak / (unit * 4)) * 4 * unit;
  const labels = Array.from({ length: 7 }, (_, i) => Math.round((i * (data.length - 1)) / 6));
  const pos = (i: number) => (100 * i) / (data.length - 1) + "%";
  const point = cursor !== null ? data[cursor] : null;
  const names = ["Automações", "Agentes de IA"];
  return (
    <section className="op-card op-chart">
      <header className="op-flex">
        <h2>Volume de execuções</h2>
        <div className="op-legend">
          {names.map((name, i) => (
            <button
              key={name}
              onClick={() => setShown(shown.map((v, j) => (i === j ? !v : v || shown[i])))}
              aria-pressed={shown[i]}
            >
              <i style={{ background: colors[i] }} />
              {name}
            </button>
          ))}
        </div>
      </header>
      <div
        className="op-plot"
        onPointerLeave={() => setCursor(null)}
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          setCursor(
            Math.max(
              0,
              Math.min(
                data.length - 1,
                Math.round(((e.clientX - rect.left) / rect.width) * (data.length - 1)),
              ),
            ),
          );
        }}
      >
        {[0, 1, 2, 3, 4].map((y) => (
          <div key={y} className="op-gridline" style={{ top: y * 25 + "%" }}>
            <span>{number((max * (4 - y)) / 4)}</span>
          </div>
        ))}
        {sets.map((values, i) => shown[i] && <Line key={i} values={values} color={colors[i]} max={max} />)}
        {data.map((d, i) => (
          <button
            className="op-tick"
            key={d.day}
            style={{ left: pos(i) }}
            onFocus={() => setCursor(i)}
            onBlur={() => setCursor(null)}
            aria-label={dayText(d.t) + ", " + d.runs + " automações, " + d.ai + " agentes"}
          >
            {labels.includes(i) && (
              <span className={labels.indexOf(i) % 2 ? "op-minor" : ""}>{dayText(d.t)}</span>
            )}
          </button>
        ))}
        {point && cursor !== null && (
          <div className="op-cursor" style={{ left: pos(cursor) }}>
            {sets.map(
              (values, i) =>
                shown[i] && (
                  <i key={i} style={{ bottom: (values[cursor] / max) * 99 + "%", background: colors[i] }} />
                ),
            )}
            <div style={cursor >= data.length / 2 ? { right: 10 } : { left: 10 }}>
              <b>{dayText(point.t)}</b>
              {names.map((name, i) => (
                <p key={name}>
                  {name} · {sets[i][cursor]}
                </p>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
function Distribution({ space, go }: Ops) {
  const n = space.apps.length;
  const slices = [
    { label: "Independente", color: colors[0] },
    { label: "Em migração", color: colors[1] },
    { label: "Lovable", color: "#ffa63b" },
  ].map((s) => ({ ...s, count: space.apps.filter((a) => locationName(a) === s.label).length }));
  return (
    <section className="op-card op-distribution">
      <header className="op-flex">
        <h2>Infraestrutura</h2>
        <button className="op-icon" aria-label="Gerenciar migrações" onClick={() => go("migrations")}>
          <ArrowUpRight />
        </button>
      </header>
      <div className="op-distribution-body">
        <div className="op-ring">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="50" fill="none" stroke="#f3f5fa" strokeWidth="15" />
            {slices.map((s, i) => {
              if (!s.count) return null;
              const offset = (slices.slice(0, i).reduce((sum, t) => sum + t.count, 0) / n) * 100;
              const gap = s.count === n ? 0 : Math.min(0.9, 25 / n);
              return (
                <circle
                  key={i}
                  cx="60"
                  cy="60"
                  r="50"
                  pathLength="100"
                  fill="none"
                  stroke={s.color}
                  strokeWidth="15"
                  transform="rotate(-90 60 60)"
                  strokeDasharray={`${(s.count / n) * 100 - gap} 100`}
                  strokeDashoffset={-offset - gap / 2}
                />
              );
            })}
          </svg>
          <div>
            <strong>{n}</strong>Aplicações
          </div>
        </div>
        <div className="op-breakdown">
          {slices.map((s) => (
            <div key={s.label}>
              <i style={{ background: s.color }} />
              {s.label}
              <b>{s.count}</b>
              <span>{n ? Math.round((s.count / n) * 100) : 0}%</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
export function AppTable({ ops, apps, overview = false }: { ops: Ops; apps: App[]; overview?: boolean }) {
  const { perApp } = metrics(ops);
  return (
    <section className="op-card op-list">
      {overview && (
        <header className="op-flex">
          <h2>Aplicações</h2>
          <button className="op-link" onClick={() => ops.go("apps")}>
            Ver todas <ArrowRight />
          </button>
        </header>
      )}
      {!apps.length ? (
        <Empty>Nenhuma aplicação encontrada.</Empty>
      ) : (
        <div className="op-scroll">
          <table>
            <thead>
              <tr>
                <th>Aplicação</th>
                <th>Área</th>
                <th>Infraestrutura</th>
                <th>Status</th>
                <th>Execuções</th>
                <th aria-label="Ação" />
              </tr>
            </thead>
            <tbody>
              {apps.map((app) => {
                const migrated = app.step === steps.length,
                  moving = !!app.step && !migrated;
                return (
                  <tr key={app.id} onClick={() => ops.go("apps", app.id)}>
                    <td>
                      <button className="op-cluster">
                        <AppIcon app={app} />
                        {app.name}
                      </button>
                    </td>
                    <td>{app.area}</td>
                    <td>
                      <span className="op-host">
                        {migrated ? <Server /> : moving ? <Cloud /> : <Heart className="op-heart" />}
                        {migrated ? "Independente" : moving ? "Híbrida" : "Lovable"}
                      </span>
                    </td>
                    <td>
                      <Tag tone={moving ? "purple" : "green"}>{moving ? "Em migração" : "Ativa"}</Tag>
                    </td>
                    <td>{number(perApp(app.id).reduce((n, u) => n + u.runs + u.ai, 0))}</td>
                    <td>
                      <ChevronRight />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
export function Overview(ops: Ops) {
  const { current, previous } = metrics(ops);
  return (
    <>
      <Indicators current={current} previous={previous} go={ops.go} />
      <div className="op-charts">
        <ActivityChart data={current} />
        <Distribution {...ops} />
      </div>
      <AppTable ops={ops} apps={ops.space.apps.slice(0, 5)} overview />
    </>
  );
}
