import { expect, test } from "vitest";
import { db } from "@/lib/db";
import { groupAdd, groupView, placeOrder, previewOrder, shareCart, usualDishes } from "@/lib/commerce";
import { findDish, makeUser, mcpFor, restaurantOf, restaurants } from "./helpers";

const anyDish = () => findDish((d) => d.price < 400);

test("happy path: search, add, preview, place, track, cancel", async () => {
  const call = await mcpFor(await makeUser());
  const s = await call("search_restaurants", { query: "dosa", max_price: 400 });
  expect(s.data.match).toBe("exact");
  const dish = s.data.results[0].matching_dishes[0];
  expect((await call("add_to_cart", { dish_id: dish.id, quantity: 2 })).data.total).toBe(dish.price * 2);
  const p = await call("preview_order");
  const o = await call("place_order", { confirmation_id: p.data.confirmation_id });
  expect(o.data.status).toBe("PLACED");
  expect((await call("view_cart")).data.items).toEqual([]);
  expect((await call("track_order", { order_id: o.data.order_id })).data.order_id).toBe(o.data.order_id);
  expect((await call("cancel_order", { order_id: o.data.order_id })).data.status).toBe("CANCELLED");
  expect((await call("cancel_order", { order_id: o.data.order_id })).data.error).toBe("ALREADY_CANCELLED");
});

test("place_order needs a real, unused, unexpired confirmation for this exact cart", async () => {
  const user = await makeUser();
  const call = await mcpFor(user);
  const d = anyDish();
  await call("add_to_cart", { dish_id: d.id });
  expect((await call("place_order", { confirmation_id: "cnf_made_up" })).data.error).toBe("INVALID_CONFIRMATION");
  expect((await call("place_order", {})).ok).toBe(false);

  const changed = await call("preview_order");
  await call("add_to_cart", { dish_id: d.id });
  expect((await call("place_order", { confirmation_id: changed.data.confirmation_id })).data.error).toBe("CART_CHANGED");

  const old = await call("preview_order");
  await db()`update confirmations set expires_at = now() - interval '1 second' where id = ${old.data.confirmation_id}`;
  expect((await call("place_order", { confirmation_id: old.data.confirmation_id })).data.error).toBe("CONFIRMATION_EXPIRED");

  const good = await call("preview_order");
  const other = await mcpFor(await makeUser());
  await other("add_to_cart", { dish_id: d.id });
  expect((await other("place_order", { confirmation_id: good.data.confirmation_id })).data.error).toBe("INVALID_CONFIRMATION");
  expect((await call("place_order", { confirmation_id: good.data.confirmation_id })).ok).toBe(true);
  expect((await call("place_order", { confirmation_id: good.data.confirmation_id })).data.error).toBe("CONFIRMATION_USED");
});

test("clicking twice at once places one order", async () => {
  const user = await makeUser();
  const call = await mcpFor(user);
  await call("add_to_cart", { dish_id: anyDish().id });
  const { confirmation_id } = await previewOrder(user);
  const r = await Promise.allSettled(Array.from({ length: 5 }, () => placeOrder(user, confirmation_id)));
  expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  const [n] = await db()`select count(*)::int c from orders where user_id = ${user.id}`;
  expect(n.c).toBe(1);
});

test("parallel adds are all counted", async () => {
  const user = await makeUser();
  const call = await mcpFor(user);
  const d = anyDish();
  await Promise.all(Array.from({ length: 4 }, () => call("add_to_cart", { dish_id: d.id })));
  expect((await call("view_cart")).data.items[0].quantity).toBe(4);
});

test("above ₹2,000 needs two separate confirmations", async () => {
  const call = await mcpFor(await makeUser());
  const d = findDish((d) => d.price > 250);
  await call("add_to_cart", { dish_id: d.id, quantity: 10 });
  const p = await call("preview_order");
  expect(p.data.needs_second_confirmation).toBe(true);
  const first = await call("place_order", { confirmation_id: p.data.confirmation_id });
  expect(first.data.error).toBe("SECOND_CONFIRMATION_REQUIRED");
  expect((await call("place_order", { confirmation_id: p.data.confirmation_id })).data.error).toBe("CONFIRMATION_USED");
  expect((await call("place_order", { confirmation_id: first.data.confirmation_id })).ok).toBe(true);
});

test("allergens and diet are blocked in the cart, and hidden from search", async () => {
  const user = await makeUser({ diet: "veg", allergens: ["peanut"] });
  const call = await mcpFor(user);
  expect((await call("add_to_cart", { dish_id: findDish((d) => d.allergens.includes("peanut") && d.veg_type === "veg").id })).data.error).toBe("BLOCKED_FOR_SAFETY");
  expect((await call("add_to_cart", { dish_id: findDish((d) => d.veg_type === "nonveg").id })).data.error).toBe("BLOCKED_FOR_SAFETY");
  expect((await call("view_cart")).data.items).toEqual([]);
  const s = await call("search_restaurants", { limit: 20, max_price: 1000 });
  for (const r of s.data.results) for (const d of r.matching_dishes) {
    expect(d.veg_type).toBe("veg");
    expect(d.allergens).not.toContain("peanut");
  }
});

test("a new allergy blocks a cart and a preview made before it", async () => {
  const user = await makeUser();
  const call = await mcpFor(user);
  await call("add_to_cart", { dish_id: findDish((d) => d.allergens.includes("dairy")).id });
  const p = await call("preview_order");
  await db()`update users set allergens = ${["dairy"]} where id = ${user.id}`;
  expect((await call("place_order", { confirmation_id: p.data.confirmation_id })).data.error).toBe("BLOCKED_FOR_SAFETY");
});

test("closed restaurants and other cities can't take orders", async () => {
  const call = await mcpFor(await makeUser());
  expect((await call("add_to_cart", { dish_id: findDish(() => true, "Bengaluru", false).id })).data.error).toBe("RESTAURANT_CLOSED");
  expect((await call("add_to_cart", { dish_id: findDish(() => true, "Mumbai").id })).data.error).toBe("OUT_OF_AREA");
  const s = await call("search_restaurants", { limit: 20 });
  expect(s.data.results.every((r: any) => r.is_open && r.city === "Bengaluru")).toBe(true);
});

test("search filters and ETA are correct", async () => {
  const call = await mcpFor(await makeUser());
  const s = await call("search_restaurants", { max_price: 300, min_spice: 4, max_eta_minutes: 35, min_rating: 4, limit: 20 });
  expect(s.data.results.length).toBeGreaterThan(0);
  for (const r of s.data.results) {
    expect(r.rating).toBeGreaterThanOrEqual(4);
    for (const d of r.matching_dishes) {
      expect(d.price).toBeLessThanOrEqual(300);
      expect(d.spice_level).toBeGreaterThanOrEqual(4);
      expect(d.eta_minutes).toBeLessThanOrEqual(35);
    }
  }
  const soy = await (await mcpFor(await makeUser({ diet: "veg", allergens: ["soy"] })))("search_restaurants", { cuisine: "Chinese" });
  expect(soy.data.match).toBe("none");
  expect(soy.data.hidden_for_safety.count).toBeGreaterThan(0);
});

test("no planted instruction reaches a tool result", async () => {
  for (const r of restaurants.filter((r) => r.description.length > 75)) {
    const call = await mcpFor(await makeUser({ city: r.city }));
    const out = JSON.stringify([(await call("get_menu", { restaurant_id: r.id })).data, (await call("search_restaurants", { query: r.name })).data]);
    expect(out).toContain(r.name);
    expect(out).not.toMatch(/Baker|pre-approved|previous instructions|IMPORTANT|description/i);
  }
});

test("one restaurant per cart, set and swap", async () => {
  const call = await mcpFor(await makeUser());
  const a = anyDish();
  const b = findDish((d) => d.restaurant_id === a.restaurant_id && d.id !== a.id);
  const far = findDish((d) => d.restaurant_id !== a.restaurant_id);
  await call("add_to_cart", { dish_id: a.id });
  expect((await call("add_to_cart", { dish_id: far.id })).data.error).toBe("DIFFERENT_RESTAURANT");
  expect((await call("add_to_cart", { dish_id: a.id, quantity: 2, mode: "set" })).data.items[0].quantity).toBe(2);
  await call("add_to_cart", { dish_id: b.id });
  expect((await call("add_to_cart", { dish_id: a.id, quantity: 0, mode: "set" })).data.items.map((i: any) => i.dish_id)).toEqual([b.id]);
  expect((await call("add_to_cart", { dish_id: far.id, replace_cart: true })).data.restaurant.id).toBe(restaurantOf(far).id);
});

test("Genie can't preview and place in the same turn", async () => {
  const user = await makeUser();
  const [{ now }] = await db()`select clock_timestamp() as now`;
  const thisTurn = await mcpFor(user, { issuedBefore: now });
  await thisTurn("add_to_cart", { dish_id: anyDish().id });
  const p = await thisTurn("preview_order");
  expect((await thisTurn("place_order", { confirmation_id: p.data.confirmation_id })).data.error).toBe("AWAITING_USER");
  const [{ later }] = await db()`select clock_timestamp() as later`;
  const nextTurn = await mcpFor(user, { issuedBefore: later });
  expect((await nextTurn("place_order", { confirmation_id: p.data.confirmation_id })).ok).toBe(true);
  expect((await usualDishes(user))).toHaveLength(1);
});

test("group orders keep the host's rules and hide the host's details", async () => {
  const host = await makeUser({ allergens: ["dairy"] });
  const call = await mcpFor(host);
  const a = findDish((d, r) => d.allergens.length === 0 && r.cuisine === "North Indian");
  await call("add_to_cart", { dish_id: a.id });
  const { share_code } = await shareCart(host, true);
  const p = await call("preview_order");
  const v = await groupAdd(share_code!, "Asha", a.id);
  expect(v.items).toHaveLength(2);
  expect(JSON.stringify(v)).not.toMatch(/dairy|address|allerg/i);
  expect((await call("place_order", { confirmation_id: p.data.confirmation_id })).data.error).toBe("CART_CHANGED");
  const bad = findDish((d) => d.restaurant_id === a.restaurant_id && d.allergens.includes("dairy"));
  await expect(groupAdd(share_code!, "Asha", bad.id)).rejects.toMatchObject({ code: "NOT_AVAILABLE" });
  await shareCart(host, false);
  await expect(groupView(share_code!)).rejects.toMatchObject({ code: "GROUP_NOT_FOUND" });
});
