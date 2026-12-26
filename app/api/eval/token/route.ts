import { createEvalUser, rateLimit } from "@/lib/auth";
import { body, clientIp, handle } from "@/lib/http";

export const POST = (req: Request) => handle(async () => {
  await rateLimit(`eval:${clientIp(req)}`, 300, 600);
  return { token: await createEvalUser(await body(req)) };
});
