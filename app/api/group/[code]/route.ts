import { rateLimit } from "@/lib/auth";
import { groupAdd, groupView } from "@/lib/commerce";
import { body, clientIp, handle } from "@/lib/http";

type Ctx = { params: Promise<{ code: string }> };
export const GET = (_: Request, { params }: Ctx) => handle(async () => groupView((await params).code));
export const POST = (req: Request, { params }: Ctx) => handle(async () => {
  await rateLimit(`group:${clientIp(req)}`, 60, 600);
  const b = await body(req);
  return groupAdd((await params).code, b.name, b.dish_id);
});
