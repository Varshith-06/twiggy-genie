import { requireUser } from "@/lib/auth";
import { usualDishes } from "@/lib/commerce";
import { ideasFor, momentIn } from "@/lib/context";
import { handle } from "@/lib/http";

export const GET = (req: Request) => handle(async () => {
  const user = await requireUser(req);
  const [moment, usual] = await Promise.all([momentIn(user.city), usualDishes(user)]);
  return { ...moment, ideas: ideasFor(moment, usual[0]?.name) };
});
