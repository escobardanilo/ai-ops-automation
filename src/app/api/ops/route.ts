import { z } from "zod";
import { getAiClient } from "@/lib/ai/client";
import { api, HttpError, json } from "@/lib/ops/http";
import { apply, blueprint, command, log, recordUsage } from "@/lib/ops/model";
import { readSpace, update } from "@/lib/ops/storage";
import { gptPrompt } from "@/lib/ops/templates";

const inference = z.strictObject({
  kind: z.literal("infer"),
  agentId: z.string().min(1).optional(),
  prompt: z.string().trim().min(3).max(5000),
});
const requestSchema = z.object({ revision: z.number().int(), action: z.union([inference, command]) });
const rate = (v?: string) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);

export async function GET(request: Request) {
  return api(request, "admin", async () => ({ state: readSpace() }));
}

export async function POST(request: Request) {
  return api(request, "admin", async () => {
    const { revision, action } = requestSchema.parse(await json(request));
    if (action.kind !== "infer") {
      return update((s) => {
        if (s.revision !== revision)
          throw new HttpError(409, "Os dados mudaram. Atualize a página antes de salvar.");
        return apply(s, action, "Admin");
      });
    }
    const agent = readSpace().agents.find((a) => a.id === action.agentId && a.active);
    if (action.agentId && !agent) throw new HttpError(422, "Agente indisponível.");
    if (!process.env.GROQ_API_KEY) throw new HttpError(503, "Configure o Groq no servidor.");
    const label = agent?.name ?? "Criação de aplicação";
    let response;
    try {
      response = await getAiClient().chat.completions.create(
        {
          model: "openai/gpt-oss-20b",
          temperature: 0.2,
          max_completion_tokens: 3000,
          messages: [
            { role: "system", content: agent?.instructions ?? gptPrompt },
            { role: "user", content: action.prompt },
          ],
          ...(agent ? {} : { response_format: { type: "json_object" as const } }),
        },
        { timeout: 45000, maxRetries: 0 },
      );
    } catch {
      update((s) => log(s, "Groq", "Falha na execução · " + label));
      throw new HttpError(502, "O Groq não respondeu. Verifique a configuração e tente novamente.");
    }
    const usage = response.usage;
    const cost =
      ((usage?.prompt_tokens ?? 0) * rate(process.env.OPS_INPUT_EUR_M) +
        (usage?.completion_tokens ?? 0) * rate(process.env.OPS_OUTPUT_EUR_M)) /
      1000000;
    const text = response.choices[0]?.message.content;
    const { state } = update((s) => {
      recordUsage(s, "studio", 0, 1, cost, usage?.total_tokens ?? 0);
      log(s, "Groq", label + " · " + (usage?.total_tokens ?? 0) + " tokens");
    });
    if (!text) throw new HttpError(502, "Resposta vazia. Atualize a página e tente novamente.");
    if (agent) return { state, result: text };
    try {
      return { state, result: blueprint.parse(JSON.parse(text)) };
    } catch {
      throw new HttpError(502, "Estrutura inválida. Atualize a página e reformule o pedido.");
    }
  });
}
