import { api, json } from "@/lib/ops/http";
import { apply, entryInput } from "@/lib/ops/model";
import { update } from "@/lib/ops/storage";

export function POST(request: Request) {
  return api(request, "ingest", async () => {
    const entry = entryInput.parse(await json(request));
    const { result } = update((s) => apply(s, { kind: "save", entry }, "API"));
    return { id: result };
  });
}
