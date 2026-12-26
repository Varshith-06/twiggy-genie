import { requireUser } from "@/lib/auth";
import { addToCart, clearCart, viewCart } from "@/lib/commerce";
import { body, handle } from "@/lib/http";

export const GET = (req: Request) => handle(async () => viewCart(await requireUser(req)));
export const DELETE = (req: Request) => handle(async () => clearCart(await requireUser(req)));
export const POST = (req: Request) => handle(async () => {
  const user = await requireUser(req);
  const b = await body(req);
  return addToCart(user, {
    dish_id: String(b.dish_id ?? ""), quantity: b.quantity == null ? 1 : Number(b.quantity),
    mode: b.mode === "set" ? "set" : "add", replace_cart: b.replace_cart === true,
  });
});
