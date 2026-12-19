import "server-only";
import { cookies } from "next/headers";
import { z } from "zod";
import { enabled, equal, sameOrigin, sessionName, validSession } from "./auth";
import { Invalid } from "./model";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function json(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json") || !request.body)
    throw new HttpError(415, "Envie JSON.");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 65536) {
      await reader.cancel();
      throw new HttpError(413, "O pedido excedeu 64 KB.");
    }
    chunks.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString()) as unknown;
  } catch {
    throw new HttpError(400, "JSON inválido.");
  }
}

export function requireOrigin(request: Request) {
  if (!sameOrigin(request)) throw new HttpError(403, "Origem inválida.");
}

export async function api(
  request: Request,
  role: "admin" | "builder" | "ingest" | "login",
  action: () => Promise<unknown>,
) {
  try {
    if (role === "admin" || role === "login") {
      if (request.method !== "GET") requireOrigin(request);
      if (role === "admin" && !validSession((await cookies()).get(sessionName)?.value))
        throw new HttpError(401, "Entre novamente.");
    } else {
      const key = role === "builder" ? process.env.OPS_CHATGPT_KEY : process.env.OPS_INGEST_KEY;
      const auth = request.headers.get("authorization") ?? "";
      if (!enabled(key) || !auth.startsWith("Bearer ") || !equal(auth.slice(7), key))
        throw new HttpError(401, "Acesso negado.");
    }
    return Response.json(await action(), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof Invalid) return Response.json({ error: e.message }, { status: 422 });
    if (e instanceof z.ZodError)
      return Response.json(
        { error: "Confira os campos informados.", field: e.issues[0]?.path },
        { status: 400 },
      );
    console.error("AI Ops request failed", e instanceof Error ? e.name : "Unknown");
    return Response.json({ error: "Não foi possível concluir o pedido." }, { status: 500 });
  }
}
