import { requireUser } from "@/lib/auth";
import { shareCart } from "@/lib/commerce";
import { body, handle } from "@/lib/http";

export const POST = (req: Request) => handle(async () => shareCart(await requireUser(req), (await body(req)).on === true));
