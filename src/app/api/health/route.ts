import { protectedMode } from "@/lib/ops/auth";
import { readSpace } from "@/lib/ops/storage";

export const dynamic = "force-dynamic";
export function GET() {
  try {
    if (protectedMode()) {
      if (process.env.OPS_ADMIN_KEY!.length < 32) throw new Error();
      readSpace();
    }
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
