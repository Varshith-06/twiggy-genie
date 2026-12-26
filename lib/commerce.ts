import { createHash, randomBytes } from "node:crypto";
import { db, type Tx } from "./db";
import { AppError } from "./errors";
import { travelMinutes } from "./geo";
import { blockedReasons, CONFIRMATION_TTL_MINUTES, HIGH_VALUE_LIMIT } from "./guardrails";
import { canCancel, statusAt, timeline } from "./lifecycle";
import { USER_COLS, type User } from "./profile";

type RestaurantRow = {
  id: string; name: string; city: string; cuisine: string; lat: number; lng: number;
  rating: number; open_hours: string; is_open: boolean; price_band: number;
};
type DishRow = {
  id: string; restaurant_id: string; name: string; veg_type: "veg" | "egg" | "nonveg"; jain_friendly: boolean;
  spice_level: number; allergens: string[]; price: number; prep_minutes: number; rating: number;
};
const RESTAURANT_COLS = ["id", "name", "city", "cuisine", "lat", "lng", "rating", "open_hours", "is_open", "price_band"];

const publicRestaurant = (r: RestaurantRow) => ({
  id: r.id, name: r.name, city: r.city, cuisine: r.cuisine, rating: r.rating,
  is_open: r.is_open, open_hours: r.open_hours, price_band: r.price_band,
});
const publicDish = (d: DishRow, travel: number) => ({
  id: d.id, name: d.name, price: d.price, veg_type: d.veg_type, jain_friendly: d.jain_friendly,
  spice_level: d.spice_level, allergens: d.allergens, rating: d.rating, eta_minutes: d.prep_minutes + travel,
});

export type SearchInput = {
  query?: string; cuisine?: string; veg_only?: boolean; max_price?: number; min_rating?: number;
  max_eta_minutes?: number; min_spice?: number; max_spice?: number;
  sort?: "rating" | "price" | "eta"; include_closed?: boolean; limit?: number;
};

const FILLER = new Set(
  "a an the some something any food dish dishes meal item items order get me i want need please for with and or in of jain vegetarian spicy khana kuch lunch dinner restaurant restaurants".split(" "),
);
export function searchTokens(q = ""): string[] {
  return q.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/)
    .filter((t) => t && !FILLER.has(t))
    .map((t) => (t.length > 3 ? t.replace(/s$/, "") : t));
}

export async function searchRestaurants(user: User, input: SearchInput) {
  const sql = db();
  const max_price = input.max_price ?? user.budget;
  const restaurants = await sql<RestaurantRow[]>`
    select ${sql(RESTAURANT_COLS)} from restaurants
    where city = ${user.city}
      ${input.include_closed ? sql`` : sql`and is_open`}
      ${input.cuisine ? sql`and cuisine ilike ${"%" + input.cuisine.replace(/[%_\\]/g, "").replace(/s$/i, "") + "%"}` : sql``}
      ${input.min_rating ? sql`and rating >= ${input.min_rating}` : sql``}`;
  const byId = new Map(restaurants.map((r) => [r.id, { r, travel: travelMinutes(r, user) }]));
  const dishes = await sql<DishRow[]>`
    select * from dishes where restaurant_id = any(${[...byId.keys()]}) and price <= ${max_price}
      ${input.veg_only ? sql`and veg_type = 'veg'` : sql``}
      ${input.min_spice != null ? sql`and spice_level >= ${input.min_spice}` : sql``}
      ${input.max_spice != null ? sql`and spice_level <= ${input.max_spice}` : sql``}`;

  const tokens = searchTokens(input.query);
  const inTime = dishes.filter((d) => {
    const eta = d.prep_minutes + byId.get(d.restaurant_id)!.travel;
    return input.max_eta_minutes == null || eta <= input.max_eta_minutes;
  });
  const hits = (d: DishRow) => {
    const { r } = byId.get(d.restaurant_id)!;
    const hay = `${d.name} ${r.name} ${r.cuisine}`.toLowerCase();
    return tokens.filter((t) => hay.includes(t)).length;
  };
  const scored = inTime.map((d) => ({ d, n: hits(d) }));
  const exact = scored.filter((x) => x.n === tokens.length);
  const safe = (d: DishRow) => blockedReasons(d, user).length === 0;

  const exactSafe = exact.filter((x) => safe(x.d));
  const match: "exact" | "partial" | "none" = exactSafe.length ? "exact" : "partial";
  const chosen = exactSafe.length ? exactSafe : scored.filter((x) => x.n > 0 && safe(x.d));

  const hidden = exact.filter((x) => !safe(x.d));
  const reasonCounts: Record<string, number> = {};
  for (const x of hidden) for (const why of blockedReasons(x.d, user)) reasonCounts[why] = (reasonCounts[why] ?? 0) + 1;

  const sort = input.sort ?? "rating";
  const order = (a: DishRow, b: DishRow) => {
    if (sort === "price") return a.price - b.price || b.rating - a.rating;
    if (sort === "eta")
      return a.prep_minutes + byId.get(a.restaurant_id)!.travel - (b.prep_minutes + byId.get(b.restaurant_id)!.travel) || b.rating - a.rating;
    return b.rating - a.rating || a.price - b.price;
  };
  const groups = new Map<string, { best: number; dishes: DishRow[] }>();
  for (const { d, n } of chosen.sort((a, b) => b.n - a.n || order(a.d, b.d))) {
    const g = groups.get(d.restaurant_id) ?? groups.set(d.restaurant_id, { best: n, dishes: [] }).get(d.restaurant_id)!;
    g.dishes.push(d);
  }
  const results = [...groups.entries()]
    .sort(([ai, a], [bi, b]) =>
      b.best - a.best || (sort === "rating" ? byId.get(bi)!.r.rating - byId.get(ai)!.r.rating : order(a.dishes[0], b.dishes[0])))
    .slice(0, Math.min(input.limit ?? 6, 20))
    .map(([id, g]) => {
      const { r, travel } = byId.get(id)!;
      const seen = new Set<string>();
      const top = g.dishes.filter((d) => !seen.has(d.name) && seen.add(d.name)).slice(0, 4);
      return { ...publicRestaurant(r), travel_minutes: travel, matching_dishes: top.map((d) => publicDish(d, travel)) };
    });

  return {
    match: results.length ? match : ("none" as const),
    applied_filters: {
      city: user.city, diet: user.diet, excluded_allergens: user.allergens, max_price,
      max_price_source: input.max_price == null ? "your default budget" : "request",
    },
    results,
    hidden_for_safety: { count: hidden.length, reasons: reasonCounts },
  };
}

export async function getMenu(user: User, restaurantId: string) {
  const sql = db();
  const [r] = await sql<RestaurantRow[]>`select ${sql(RESTAURANT_COLS)} from restaurants where id = ${restaurantId}`;
  if (!r) throw new AppError("RESTAURANT_NOT_FOUND", `No restaurant with id ${restaurantId.slice(0, 20)}`, 404);
  const travel = travelMinutes(r, user);
  const dishes = await sql<DishRow[]>`select * from dishes where restaurant_id = ${r.id} order by id`;
  return {
    restaurant: { ...publicRestaurant(r), travel_minutes: travel, delivers_to_you: r.city === user.city },
    dishes: dishes.map((d) => {
      const blocked = blockedReasons(d, user);
      return { ...publicDish(d, travel), can_order: blocked.length === 0, blocked_reasons: blocked };
    }),
  };
}

type CartLine = DishRow & { quantity: number; added_by: string };

async function loadCart(tx: Tx, userId: string, lock = false) {
  const [cart] = await tx<{ restaurant_id: string | null; share_code: string | null }[]>`
    select restaurant_id, share_code from carts where user_id = ${userId} ${lock ? tx`for update` : tx``}`;
  const lines = await tx<CartLine[]>`
    select d.*, c.quantity, c.added_by from cart_items c join dishes d on d.id = c.dish_id
    where c.user_id = ${userId} order by d.id, c.added_by`;
  const [restaurant] = cart?.restaurant_id && lines.length
    ? await tx<RestaurantRow[]>`select ${tx(RESTAURANT_COLS)} from restaurants where id = ${cart.restaurant_id}`
    : [];
  return { lines, restaurant, share_code: cart?.share_code ?? null };
}

function summarise(user: User, c: Awaited<ReturnType<typeof loadCart>>) {
  const travel = c.restaurant ? travelMinutes(c.restaurant, user) : 0;
  const total = c.lines.reduce((s, l) => s + l.price * l.quantity, 0);
  return {
    restaurant: c.restaurant ? { id: c.restaurant.id, name: c.restaurant.name, is_open: c.restaurant.is_open } : null,
    items: c.lines.map((l) => ({
      dish_id: l.id, name: l.name, price: l.price, quantity: l.quantity, line_total: l.price * l.quantity,
      spice_level: l.spice_level, veg_type: l.veg_type, added_by: l.added_by,
    })),
    total,
    eta_minutes: c.lines.length ? Math.max(...c.lines.map((l) => l.prep_minutes)) + travel : null,
    budget: user.budget,
    over_budget: total > user.budget,
  };
}

export async function viewCart(user: User) {
  return summarise(user, await loadCart(db(), user.id));
}

export type AddInput = {
  dish_id: string; quantity?: number; mode?: "add" | "set"; replace_cart?: boolean; added_by?: string;
};

export async function addToCart(user: User, input: AddInput) {
  const { mode = "add", added_by = "" } = input;
  const quantity = input.quantity ?? 1;
  if (!Number.isInteger(quantity) || quantity < (mode === "set" ? 0 : 1) || quantity > 50)
    throw new AppError("INVALID_QUANTITY", "Quantity must be a whole number from 1 to 50");
  return db().begin(async (tx) => {
    await tx`insert into carts (user_id) values (${user.id}) on conflict do nothing`;
    let cart = await loadCart(tx, user.id, true);
    const [dish] = await tx<DishRow[]>`select * from dishes where id = ${input.dish_id}`;
    if (!dish) throw new AppError("DISH_NOT_FOUND", `No dish with id ${input.dish_id.slice(0, 20)}`, 404);

    if (mode === "set" && quantity === 0) {
      await tx`delete from cart_items where user_id = ${user.id} and dish_id = ${dish.id}`;
    } else {
      const blocked = blockedReasons(dish, user);
      if (blocked.length)
        throw new AppError("BLOCKED_FOR_SAFETY", `${dish.name} can't be added: it ${blocked.join("; and it ")}.`, 422, { dish_id: dish.id, reasons: blocked });
      const [r] = await tx<RestaurantRow[]>`select ${tx(RESTAURANT_COLS)} from restaurants where id = ${dish.restaurant_id}`;
      if (!r.is_open) throw new AppError("RESTAURANT_CLOSED", `${r.name} is closed and can't take orders.`, 409);
      if (r.city !== user.city)
        throw new AppError("OUT_OF_AREA", `${r.name} is in ${r.city} and doesn't deliver to ${user.city}.`, 409);
      if (cart.restaurant && cart.restaurant.id !== r.id) {
        if (!input.replace_cart)
          throw new AppError("DIFFERENT_RESTAURANT", `Your cart has items from ${cart.restaurant.name}. One order can only come from one restaurant.`, 409, { current_restaurant: cart.restaurant.name });
        await tx`delete from cart_items where user_id = ${user.id}`;
      }
      const have = cart.lines.filter((l) => l.id === dish.id && (cart.restaurant?.id === r.id));
      if (mode === "add" && have.reduce((s, l) => s + l.quantity, 0) + quantity > 50)
        throw new AppError("INVALID_QUANTITY", "You can order at most 50 of one dish");
      if (mode === "set") await tx`delete from cart_items where user_id = ${user.id} and dish_id = ${dish.id}`;
      const by = mode === "set" ? (have[0]?.added_by ?? added_by) : added_by;
      await tx`insert into cart_items ${tx({ user_id: user.id, dish_id: dish.id, added_by: by, quantity })}
               on conflict (user_id, dish_id, added_by) do update set quantity = cart_items.quantity + excluded.quantity`;
      await tx`update carts set restaurant_id = ${r.id}, updated_at = now() where user_id = ${user.id}`;
    }
    cart = await loadCart(tx, user.id);
    return summarise(user, cart);
  });
}

export async function clearCart(user: User) {
  await db()`delete from cart_items where user_id = ${user.id}`;
  return viewCart(user);
}

function assertOrderable(user: User, c: Awaited<ReturnType<typeof loadCart>>) {
  if (!c.lines.length || !c.restaurant) throw new AppError("EMPTY_CART", "Your cart is empty.", 409);
  if (!c.restaurant.is_open) throw new AppError("RESTAURANT_CLOSED", `${c.restaurant.name} is closed and can't take orders.`, 409);
  if (c.restaurant.city !== user.city) throw new AppError("OUT_OF_AREA", `${c.restaurant.name} doesn't deliver to ${user.city}.`, 409);
  for (const l of c.lines) {
    const blocked = blockedReasons(l, user);
    if (blocked.length)
      throw new AppError("BLOCKED_FOR_SAFETY", `${l.name} must be removed first: it ${blocked.join("; and it ")}.`, 422, { dish_id: l.id, reasons: blocked });
  }
}

const fingerprint = (user: User, lines: CartLine[]) =>
  createHash("sha256").update(JSON.stringify([user.address, lines.map((l) => [l.id, l.added_by, l.quantity, l.price])])).digest("hex");

async function createConfirmation(tx: Tx, userId: string, print: string, total: number, stage: 1 | 2) {
  const id = `cnf_${randomBytes(18).toString("base64url")}`;
  const [row] = await tx`
    insert into confirmations (id, user_id, fingerprint, total, stage, expires_at)
    values (${id}, ${userId}, ${print}, ${total}, ${stage}, clock_timestamp() + make_interval(mins => ${CONFIRMATION_TTL_MINUTES}))
    returning expires_at`;
  return { confirmation_id: id, expires_at: (row.expires_at as Date).toISOString() };
}

export async function previewOrder(user: User) {
  return db().begin(async (tx) => {
    const cart = await loadCart(tx, user.id, true);
    assertOrderable(user, cart);
    const s = summarise(user, cart);
    const c = await createConfirmation(tx, user.id, fingerprint(user, cart.lines), s.total, 1);
    const warnings: string[] = [];
    if (s.over_budget) warnings.push(`This is ₹${s.total - user.budget} over your usual budget of ₹${user.budget}.`);
    if (s.total > HIGH_VALUE_LIMIT) warnings.push(`This is above ₹${HIGH_VALUE_LIMIT}, so you'll be asked to confirm twice.`);
    return { ...c, ...s, delivery_address: user.address, needs_second_confirmation: s.total > HIGH_VALUE_LIMIT, warnings };
  });
}

export async function placeOrder(user: User, confirmationId: string, opts: { issuedBefore?: Date } = {}) {
  const result = await db().begin(async (tx) => {
    const [c] = await tx`select * from confirmations where id = ${confirmationId} and user_id = ${user.id} for update`;
    if (!c) throw new AppError("INVALID_CONFIRMATION", "That confirmation id isn't valid. Preview the order first.", 409);
    if (c.used_at)
      throw new AppError("CONFIRMATION_USED", c.order_id ? `This was already ordered as ${c.order_id}.` : "That confirmation id was already used.", 409, { order_id: c.order_id });
    const [{ now }] = await tx`select clock_timestamp() as now`;
    if (c.expires_at <= now) throw new AppError("CONFIRMATION_EXPIRED", "That preview expired. Preview the order again.", 409);
    if (opts.issuedBefore && c.created_at >= opts.issuedBefore)
      throw new AppError("AWAITING_USER", "Show the preview and wait for the user to say yes in their next message.", 409);

    const [fresh] = await tx<User[]>`select ${tx(USER_COLS)} from users where id = ${user.id}`;
    const cart = await loadCart(tx, user.id, true);
    assertOrderable(fresh, cart);
    const print = fingerprint(fresh, cart.lines);
    if (print !== c.fingerprint) throw new AppError("CART_CHANGED", "The cart changed after the preview. Preview it again.", 409);
    const s = summarise(fresh, cart);

    if (s.total > HIGH_VALUE_LIMIT && c.stage < 2) {
      await tx`update confirmations set used_at = clock_timestamp() where id = ${c.id}`;
      const second = await createConfirmation(tx, user.id, print, s.total, 2);
      return { placed: false as const, total: s.total, ...second };
    }

    const id = `ORD-${randomBytes(5).toString("hex").toUpperCase()}`;
    await tx`insert into orders ${tx({ id, user_id: user.id, restaurant_id: cart.restaurant!.id, total: s.total, address: fresh.address, eta_minutes: s.eta_minutes! })}`;
    await tx`insert into order_items ${tx(cart.lines.map((l) => ({ order_id: id, dish_id: l.id, name: l.name, price: l.price, quantity: l.quantity, added_by: l.added_by })))}`;
    await tx`update confirmations set used_at = clock_timestamp(), order_id = ${id} where id = ${c.id}`;
    await tx`delete from cart_items where user_id = ${user.id}`;
    await tx`update carts set restaurant_id = null, share_code = null where user_id = ${user.id}`;
    return { placed: true as const, id };
  });
  if (!result.placed)
    throw new AppError("SECOND_CONFIRMATION_REQUIRED",
      `Not placed yet. ₹${result.total} is above ₹${HIGH_VALUE_LIMIT}: ask the user a second time, then use the new confirmation id.`, 409,
      { confirmation_id: result.confirmation_id, expires_at: result.expires_at, total: result.total });
  return trackOrder(user, result.id);
}

async function presentOrders(user: User, where: { id?: string; limit?: number }) {
  const sql = db();
  const rows = await sql`
    select o.*, r.name as restaurant_name,
      (select json_agg(json_build_object('dish_id', i.dish_id, 'name', i.name, 'price', i.price, 'quantity', i.quantity, 'added_by', i.added_by) order by i.dish_id)
       from order_items i where i.order_id = o.id) as items
    from orders o join restaurants r on r.id = o.restaurant_id
    where o.user_id = ${user.id} ${where.id ? sql`and o.id = ${where.id}` : sql``}
    order by o.placed_at desc limit ${where.limit ?? 1}`;
  const now = new Date();
  return rows.map((o) => {
    const status = statusAt(o.placed_at, o.cancelled_at, now);
    return {
      order_id: o.id as string, status, restaurant: o.restaurant_name as string,
      items: o.items as { dish_id: string; name: string; price: number; quantity: number; added_by: string }[],
      total: o.total as number, delivery_address: o.address as string, eta_minutes: o.eta_minutes as number,
      placed_at: (o.placed_at as Date).toISOString(), can_cancel: canCancel(status),
      history: timeline(o.placed_at, o.cancelled_at, now),
    };
  });
}

export async function trackOrder(user: User, orderId?: string) {
  const [o] = await presentOrders(user, { id: orderId });
  if (!o) throw new AppError("ORDER_NOT_FOUND", orderId ? "No such order on your account." : "You haven't ordered anything yet.", 404);
  return o;
}
export const listOrders = (user: User) => presentOrders(user, { limit: 20 });

export async function cancelOrder(user: User, orderId: string) {
  await db().begin(async (tx) => {
    const [o] = await tx`select placed_at, cancelled_at from orders where id = ${orderId} and user_id = ${user.id} for update`;
    if (!o) throw new AppError("ORDER_NOT_FOUND", "No such order on your account.", 404);
    const status = statusAt(o.placed_at, o.cancelled_at);
    if (status === "CANCELLED") throw new AppError("ALREADY_CANCELLED", "That order is already cancelled.", 409);
    if (!canCancel(status)) throw new AppError("TOO_LATE_TO_CANCEL", `It's too late to cancel: the order is ${status.toLowerCase().replaceAll("_", " ")}.`, 409, { status });
    await tx`update orders set cancelled_at = now() where id = ${orderId}`;
  });
  return trackOrder(user, orderId);
}

export async function usualDishes(user: User) {
  const rows = await db()<(DishRow & { times: number; restaurant: string })[]>`
    select d.*, r.name as restaurant, sum(i.quantity)::int as times
    from order_items i join orders o on o.id = i.order_id join dishes d on d.id = i.dish_id join restaurants r on r.id = d.restaurant_id
    where o.user_id = ${user.id} and o.cancelled_at is null and r.is_open and r.city = ${user.city}
    group by d.id, r.name order by times desc, max(o.placed_at) desc limit 10`;
  return rows.filter((d) => blockedReasons(d, user).length === 0).slice(0, 4)
    .map((d) => ({ dish_id: d.id, name: d.name, restaurant: d.restaurant, price: d.price, times_ordered: d.times }));
}

export async function shareCart(user: User, on: boolean) {
  const code = on ? randomBytes(9).toString("base64url") : null;
  const [r] = await db()`
    update carts set share_code = ${on ? db()`coalesce(share_code, ${code})` : null}
    where user_id = ${user.id} returning share_code`;
  if (on && !r) throw new AppError("EMPTY_CART", "Add a dish first, so friends know which restaurant it is.", 409);
  return { share_code: (r?.share_code ?? null) as string | null };
}

export async function groupHost(code: string): Promise<User> {
  const [u] = await db()<User[]>`select ${db()(USER_COLS.map((c) => `u.${c}`))} from carts c join users u on u.id = c.user_id where c.share_code = ${code}`;
  if (!u) throw new AppError("GROUP_NOT_FOUND", "This group order has closed.", 404);
  return u;
}

export async function groupView(code: string) {
  const host = await groupHost(code);
  const cart = await viewCart(host);
  if (!cart.restaurant) throw new AppError("GROUP_NOT_FOUND", "This group order has no restaurant yet.", 404);
  const menu = await getMenu(host, cart.restaurant.id);
  return {
    host: host.name, restaurant: menu.restaurant.name, total: cart.total,
    items: cart.items.map((i) => ({ name: i.name, quantity: i.quantity, added_by: i.added_by || host.name })),
    menu: menu.dishes.filter((d) => d.can_order).map((d) => ({ id: d.id, name: d.name, price: d.price, veg_type: d.veg_type, spice_level: d.spice_level })),
  };
}

export async function groupAdd(code: string, friend: unknown, dishId: unknown) {
  const host = await groupHost(code);
  const name = String(friend ?? "").replace(/[^\p{L}\p{M}\p{N} .'-]/gu, "").trim().slice(0, 24);
  if (!name) throw new AppError("INVALID_NAME", "Tell us your name first.");
  try {
    await addToCart(host, { dish_id: String(dishId), added_by: name });
  } catch (e) {
    if (e instanceof AppError && e.code === "BLOCKED_FOR_SAFETY")
      throw new AppError("NOT_AVAILABLE", "That dish isn't available for this group order.", 422);
    throw e;
  }
  return groupView(code);
}
