import { cookies } from "next/headers";
import { z } from "zod";
import { equal, maxAge, newSession, sessionName } from "@/lib/ops/auth";
import { api, HttpError, json } from "@/lib/ops/http";

export async function POST(request: Request) {
  return api(request, "login", async () => {
    const { key } = z.object({ key: z.string() }).parse(await json(request));
    if (!equal(key, process.env.OPS_ADMIN_KEY)) throw new HttpError(401, "Chave de acesso inválida.");
    (await cookies()).set(sessionName, newSession(), {
      httpOnly: true,
      sameSite: "strict",
      secure: request.headers.get("origin")?.startsWith("https:"),
      maxAge,
      path: "/",
    });
    return { ok: true };
  });
}
export async function DELETE(request: Request) {
  return api(request, "login", async () => {
    (await cookies()).delete(sessionName);
    return { ok: true };
  });
}
