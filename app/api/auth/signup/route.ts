import { issueToken, rateLimit, signUp } from "@/lib/auth";
import { body, clientIp, handle, sessionCookie } from "@/lib/http";

export const POST = (req: Request) => handle(async () => {
  await rateLimit(`signup:${clientIp(req)}`, 20, 3600);
  const { token } = await issueToken(await signUp(await body(req)), "session");
  return Response.json({ ok: true }, { headers: { "Set-Cookie": sessionCookie(token) } });
});
