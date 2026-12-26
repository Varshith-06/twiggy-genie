import { requireUser } from "@/lib/auth";
import { listOrders, placeOrder } from "@/lib/commerce";
import { body, handle } from "@/lib/http";

export const GET = (req: Request) => handle(async () => listOrders(await requireUser(req)));
export const POST = (req: Request) => handle(async () => {
  const user = await requireUser(req);
  return placeOrder(user, String((await body(req)).confirmation_id ?? ""));
});
