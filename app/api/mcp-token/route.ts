import { requireUser, rotateMcpToken } from "@/lib/auth";
import { handle } from "@/lib/http";

export const POST = (req: Request) => handle(async () => rotateMcpToken((await requireUser(req)).id));
