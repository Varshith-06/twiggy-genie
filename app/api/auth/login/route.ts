import { issueToken, logIn, rateLimit } from "@/lib/auth";
import { body, clientIp, handle, sessionCookie } from "@/lib/http";

export const POST = (req: Request) => handle(async () => {
  const b = await body(req);
  await rateLimit(`login:${clientIp(req)}`, 30, 600);
  await rateLimit(`login:${String(b.email).toLowerCase().slice(0, 200)}`, 10, 600);
  const { token } = await issueToken(await logIn(b.email, b.password), "session");
  return Response.json({ ok: true }, { headers: { "Set-Cookie": sessionCookie(token) } });
});
