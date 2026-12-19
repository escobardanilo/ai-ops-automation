import { api, json } from "@/lib/ops/http";
import { apply, blueprint, type App } from "@/lib/ops/model";
import { readSpace, update } from "@/lib/ops/storage";

// Only expose the application schema to GPT, never business data or agent instructions.
function design({ id, name, description, area, fields, stages }: App) {
  return { id, name, description, area, fields, stages };
}
export function GET(request: Request) {
  return api(request, "builder", async () =>
    readSpace().apps.map(({ id, name, area }) => ({ id, name, area })),
  );
}
export function POST(request: Request) {
  return api(request, "builder", async () => {
    const spec = blueprint.parse(await json(request));
    const { state } = update((s) => apply(s, { kind: "create", spec }, "ChatGPT"));
    return design(state.apps[0]);
  });
}
