import { areas, dayMs, emptySpace, isoDay, steps, type Spec } from "./model";

const models: [string, string, string][] = [
  ["CRM Comercial", "Cliente,Contato,Email,Valor", "Novo lead,Negociação,Ganho,Perdido"],
  ["Energia Solar", "Cliente,Consumo,Potência,Data", "Análise,Proposta,Instalação"],
  ["Telecom Gestão", "Cliente,Plano,Telefone,Valor", "Solicitado,Ativação,Ativo"],
  ["Seguros Plus", "Segurado,Apólice,Vencimento,Prêmio", "Cotação,Vigente,Renovar"],
  ["Contact Center", "Cliente,Canal,Assunto,Atendente", "Aberto,Em atendimento,Resolvido"],
  ["Gestão Documental", "Documento,Referência,Responsável,Prazo", "Recebido,Em revisão,Arquivado"],
  ["Central de Serviços", "Solicitante,Descrição,Prioridade", "Pendente,Em execução,Concluído"],
  ["Contas a Pagar", "Fornecedor,Fatura,Valor,Vencimento", "Recebida,Revisão,Paga"],
  ["Minha aplicação", "Nome,Descrição", "Novo,Em andamento,Concluído"],
];

export function template(area: Spec["area"]): Spec {
  const [name, labels, stages] = models[areas.indexOf(area)];
  return {
    area,
    name,
    description: "",
    stages: stages.split(","),
    fields: labels.split(",").map((label, index) => ({
      label,
      required: index === 0,
      type:
        label === "Email"
          ? "email"
          : /Data|Prazo|Vencimento/.test(label)
            ? "data"
            : /Consumo|Potência|Valor|Prêmio/.test(label)
              ? "número"
              : "texto",
    })),
  };
}

export const gptPrompt = `Projete uma aplicação para a Central AI Ops. Devolva apenas um objeto JSON, sem Markdown, com as chaves name (1 a 64 caracteres), area (uma de ${areas.join(", ")}), description (até 350 caracteres), fields (de 1 a 20 objetos com label, type e required booleano, type é texto, número, data ou email) e stages (de 2 a 10 textos em ordem). Use nomes de campos e etapas distintos, com até 40 caracteres. Não inclua dados de pessoas nem código. Meu pedido é `;

export function demonstration(now: number) {
  const space = emptySpace();
  space.budget = 1800;
  const demo = [
    [0, "", 5, 96],
    [1, "", 3, 125],
    [2, "", 5, 88],
    [3, "", 0, 115],
    [4, "", 5, 154],
    [5, "", 2, 45],
    [6, "", 5, 74],
    [7, "", 5, 65],
    [0, "Portal de Clientes", 0, 110],
    [1, "Contratos de Energia", 5, 80],
    [3, "Renovações", 1, 68],
    [2, "Fibra Connect", 5, 42],
  ] as const;
  demo.forEach(([index, customName, step, monthly], i) => {
    const spec = template(areas[index]);
    const app = {
      ...spec,
      name: customName || spec.name,
      id: "app-" + i,
      step,
      monthly,
      created: now - (i < 9 ? 65 - i * 5 : [12, 6, 2][i - 9]) * dayMs,
    };
    space.apps.push(app);
    const examples = ["Horizonte", "Aurora", "Ponte Sul"];
    examples.forEach((value, j) => {
      space.entries.push({
        id: app.id + "-" + j,
        updated: now - j * dayMs,
        appId: app.id,
        values: { [spec.fields[0].label]: value },
        stage: app.stages[j],
      });
    });
    if (i < 5)
      space.rules.push({
        id: "rule-" + i,
        name: "Triagem · " + spec.name,
        appId: app.id,
        field: spec.fields[0].label,
        contains: "prioritário",
        stage: spec.stages[1],
        active: true,
      });
  });
  const agents = [
    "Qualificação de leads",
    "Análise de faturas",
    "Triagem de chamados",
    "Revisão de apólices",
    "Resumo de contratos",
    "Suporte ao cliente",
    "Planejamento comercial",
    "Eficiência energética",
  ];
  space.agents = agents.map((name, i) => ({
    id: "agent-" + i,
    name,
    instructions:
      "Atue como especialista em " +
      name.toLowerCase() +
      ". Analise o pedido, identifique riscos e sugira os próximos passos em português.",
    active: true,
    created: now - (i === 7 ? 4 : 66 - 7 * i) * dayMs,
  }));
  // Deterministic daily totals for the clearly labelled, browser-only sample.
  const automation = [360, 515, 438, 710, 586, 641, 486, 590, 784, 661, 730, 613, 851, 903];
  const ai = [155, 238, 195, 335, 258, 380, 240, 304, 382, 291, 465, 345, 494, 551];
  for (let d = 59; d >= 0; d--) {
    const day = isoDay(now - d * dayMs);
    const idx = (69 - d) % 14;
    const active = space.apps.filter((a) => isoDay(a.created) <= day);
    const scale = d < 14 ? 1 : 0.79 + 0.13 * Math.sin(d);
    active.forEach((app, i) => {
      const weight = (scale * (active.length - i) * 2) / (active.length * (active.length + 1));
      const runs = Math.round(automation[idx] * weight);
      const calls = Math.round(ai[idx] * weight);
      space.usage.push({
        appId: app.id,
        day,
        runs,
        ai: calls,
        tokens: calls * 2300,
        euros: calls * (d < 14 ? 0.009 : 0.019),
      });
    });
  }
  space.events = [
    "Triagem · CRM Comercial executada",
    "Análise de faturas concluída",
    "Energia Solar · etapa 3 de 5 confirmada",
    "Aplicação criada · Fibra Connect",
  ].map((message, i) => ({ message, source: "Demonstração", time: now - [4, 17, 138, 2880][i] * 60000 }));
  space.apps.filter((a) => a.step === 5).forEach((a) => (a.step = steps.length));
  return space;
}
