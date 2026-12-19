import { api, HttpError, json } from "@/lib/ops/http";
import { apply, extension, type Space } from "@/lib/ops/model";
import { readSpace, update } from "@/lib/ops/storage";

function design(space: Space, id: string) {
  const app = space.apps.find((a) => a.id === id);
  if (!app) throw new HttpError(404, "Aplicação não encontrada.");
  const { name, description, area, fields, stages } = app;
  return { id, name, description, area, fields, stages };
}
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
  return api(request, "builder", async () => design(readSpace(), (await context.params).id));
}
export async function PATCH(request: Request, context: Context) {
  return api(request, "builder", async () => {
    const { id } = await context.params;
    const changes = extension.parse(await json(request));
    const { state } = update((s) => apply(s, { kind: "extend", id, changes }, "ChatGPT"));
    return design(state, id);
  });
}
