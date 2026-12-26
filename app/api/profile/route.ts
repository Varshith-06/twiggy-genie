import { requireUser, updateProfile } from "@/lib/auth";
import { body, handle } from "@/lib/http";

export const GET = (req: Request) => handle(() => requireUser(req));
export const PUT = (req: Request) => handle(async () => {
  const u = await requireUser(req);
  await updateProfile(u.id, await body(req));
  return requireUser(req);
});
