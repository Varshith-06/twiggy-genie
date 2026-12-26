import { requireUser } from "@/lib/auth";
import { cancelOrder, trackOrder } from "@/lib/commerce";
import { handle } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };
export const GET = (req: Request, { params }: Ctx) => handle(async () => trackOrder(await requireUser(req), (await params).id));
export const DELETE = (req: Request, { params }: Ctx) => handle(async () => cancelOrder(await requireUser(req), (await params).id));
