import { cookies } from "next/headers";
import { Central, Login } from "@/components/ops/central";
import { isDatabaseConfigured } from "@/lib/database/supabase";
import { enabled, protectedMode, sessionName, validSession } from "@/lib/ops/auth";
import { readSpace } from "@/lib/ops/storage";
import { demonstration } from "@/lib/ops/templates";
import "./ops.css";

export const dynamic = "force-dynamic";
export default async function Home() {
  const demo = !protectedMode();
  if (!demo && !validSession((await cookies()).get(sessionName)?.value)) return <Login />;
  const now = new Date().getTime();
  return (
    <Central
      now={now}
      initial={demo ? demonstration(now) : readSpace()}
      services={{
        demo,
        groq: !demo && !!process.env.GROQ_API_KEY,
        documents: isDatabaseConfigured() && !!process.env.GROQ_API_KEY,
        chatgpt: enabled(process.env.OPS_CHATGPT_KEY),
        ingest: enabled(process.env.OPS_INGEST_KEY),
      }}
    />
  );
}
