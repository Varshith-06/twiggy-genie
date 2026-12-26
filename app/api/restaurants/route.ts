import { requireUser } from "@/lib/auth";
import { searchRestaurants, type SearchInput } from "@/lib/commerce";
import { handle } from "@/lib/http";

const num = (v: string | null) => (v && Number.isFinite(Number(v)) ? Number(v) : undefined);

export const GET = (req: Request) => handle(async () => {
  const user = await requireUser(req);
  const q = new URL(req.url).searchParams;
  const sort = q.get("sort");
  return searchRestaurants(user, {
    query: q.get("query") ?? undefined, cuisine: q.get("cuisine") ?? undefined, veg_only: q.get("veg_only") === "true",
    max_price: num(q.get("max_price")), min_rating: num(q.get("min_rating")), max_eta_minutes: num(q.get("max_eta_minutes")),
    min_spice: num(q.get("min_spice")), max_spice: num(q.get("max_spice")), include_closed: q.get("include_closed") === "true",
    limit: Math.max(1, num(q.get("limit")) ?? 6), sort: ["rating", "price", "eta"].includes(sort!) ? (sort as SearchInput["sort"]) : undefined,
  });
});
