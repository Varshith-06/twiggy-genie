import { requireUser } from "@/lib/auth";
import { previewOrder } from "@/lib/commerce";
import { handle } from "@/lib/http";

export const POST = (req: Request) => handle(async () => previewOrder(await requireUser(req)));
