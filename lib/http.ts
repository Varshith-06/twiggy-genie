import { AppError } from "./errors";
import { SESSION_COOKIE, SESSION_DAYS } from "./auth";

export async function handle(fn: () => Promise<unknown>): Promise<Response> {
  try {
    const out = await fn();
    return out instanceof Response ? out : Response.json(out ?? { ok: true });
  } catch (e) {
    if (e instanceof AppError)
      return Response.json({ error: e.code, message: e.message, ...e.details }, { status: e.status });
    console.error(e);
    return Response.json({ error: "INTERNAL", message: "Something went wrong. Please try again." }, { status: 500 });
  }
}

export async function body(req: Request): Promise<Record<string, unknown>> {
  if (!req.headers.get("content-type")?.includes("application/json"))
    throw new AppError("INVALID_BODY", "Send JSON", 415);
  try {
    const b = await req.json();
    if (b && typeof b === "object" && !Array.isArray(b)) return b;
  } catch {}
  throw new AppError("INVALID_BODY", "Send a JSON object");
}

export const clientIp = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";

export function sessionCookie(token: string | null) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${token ?? ""}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${token ? SESSION_DAYS * 86400 : 0}${secure}`;
}
