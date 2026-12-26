import { requestToken, revokeToken } from "@/lib/auth";
import { handle, sessionCookie } from "@/lib/http";

export const POST = (req: Request) => handle(async () => {
  const t = requestToken(req);
  if (t) await revokeToken(t);
  return Response.json({ ok: true }, { headers: { "Set-Cookie": sessionCookie(null) } });
});
