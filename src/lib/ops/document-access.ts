import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { protectedMode, sessionName, validSession } from "./auth";

export async function canUseDocuments() {
  return !protectedMode() || validSession((await cookies()).get(sessionName)?.value);
}

export async function requireDocumentAccess() {
  if (!(await canUseDocuments())) redirect("/");
}
