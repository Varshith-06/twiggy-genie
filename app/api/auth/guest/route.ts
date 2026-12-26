import { createGuest, issueToken, rateLimit } from "@/lib/auth";
import { clientIp, handle, sessionCookie } from "@/lib/http";

export const POST = (req: Request) => handle(async () => {
  await rateLimit(`signup:${clientIp(req)}`, 20, 3600);
  const { token } = await issueToken(await createGuest(), "session");
  return Response.json({ ok: true }, { headers: { "Set-Cookie": sessionCookie(token) } });
});
