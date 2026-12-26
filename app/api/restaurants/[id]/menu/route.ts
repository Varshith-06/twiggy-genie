import { requireUser } from "@/lib/auth";
import { getMenu } from "@/lib/commerce";
import { handle } from "@/lib/http";

export const GET = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  handle(async () => getMenu(await requireUser(req), (await params).id));
