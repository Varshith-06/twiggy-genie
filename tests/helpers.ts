import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createEvalUser, userForToken } from "@/lib/auth";
import { createMcpServer } from "@/lib/mcp";
import type { User } from "@/lib/profile";
import dishes from "@/data/dishes.json";
import restaurants from "@/data/restaurants.json";

export type Dish = (typeof dishes)[number];
const byId = new Map(restaurants.map((r) => [r.id, r]));
export const restaurantOf = (d: Dish) => byId.get(d.restaurant_id)!;
export { dishes, restaurants };

export function findDish(test: (d: Dish, r: (typeof restaurants)[number]) => boolean, city = "Bengaluru", open = true) {
  const d = dishes.find((d) => restaurantOf(d).city === city && restaurantOf(d).is_open === open && test(d, restaurantOf(d)));
  if (!d) throw new Error("no such dish in the dataset");
  return d;
}

export async function makeUser(p: Record<string, unknown> = {}): Promise<User> {
  const token = await createEvalUser({ diet: "nonveg", allergens: [], city: "Bengaluru", budget: 500, ...p });
  return (await userForToken(token))!;
}

export async function mcpFor(user: User, opts?: { issuedBefore?: Date }) {
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "1" });
  await Promise.all([createMcpServer(user, opts).connect(a), client.connect(b)]);
  return async (name: string, args: Record<string, unknown> = {}) => {
    const r = await client.callTool({ name, arguments: args });
    const text = (r.content as { text: string }[])[0].text;
    let data: any;
    try { data = JSON.parse(text); } catch { data = { message: text }; }
    return { ok: !r.isError, data };
  };
}
