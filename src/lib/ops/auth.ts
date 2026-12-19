import { createHmac, timingSafeEqual } from "node:crypto";

export const sessionName = "ops_session";
export const maxAge = 8 * 60 * 60;
export const protectedMode = () => Boolean(process.env.OPS_ADMIN_KEY);
export function equal(a: string, b?: string) {
  if (!b || b.length < 32) return false;
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
function sign(expires: string) {
  return createHmac("sha256", process.env.OPS_ADMIN_KEY!)
    .update("ops:" + expires)
    .digest("hex");
}
export function newSession() {
  const expiry = String(Date.now() + maxAge * 1000);
  return expiry + "." + sign(expiry);
}
export function validSession(value?: string) {
  if (!value || !process.env.OPS_ADMIN_KEY || process.env.OPS_ADMIN_KEY.length < 32) return false;
  const [expires, signature] = value.split(".");
  return Number(expires) > Date.now() && equal(signature ?? "", sign(expires));
}
export function enabled(key?: string) {
  return (
    !!key &&
    key.length >= 32 &&
    (process.env.OPS_ADMIN_KEY?.length ?? 0) >= 32 &&
    key !== process.env.OPS_ADMIN_KEY &&
    process.env.OPS_CHATGPT_KEY !== process.env.OPS_INGEST_KEY
  );
}
export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || !URL.canParse(origin)) return false;
  const url = new URL(origin);
  return ["http:", "https:"].includes(url.protocol) && url.host === request.headers.get("host");
}
