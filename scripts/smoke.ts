// npm run smoke -- https://your-site.vercel.app
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
let failed = 0;
const check = (name: string, ok: unknown, extra = "") => { if (!ok) failed++; console.log(`${ok ? "PASS" : "FAIL"}  ${name} ${ok ? "" : extra}`); };

async function connect(profile: object) {
  const r = await fetch(`${base}/api/eval/token`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(profile) });
  const { token } = await r.json();
  const client = new Client({ name: "smoke", version: "1" });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }));
  const call = async (name: string, args = {}) => {
    const t = await client.callTool({ name, arguments: args });
    return { ok: !t.isError, ...JSON.parse((t.content as { text: string }[])[0].text) };
  };
  return { client, call, token };
}

const noAuth = await fetch(`${base}/mcp`, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" }, body: "{}" });
check("no token is refused", noAuth.status === 401, String(noAuth.status));

const { client, call } = await connect({ diet: "nonveg", allergens: [], city: "Bengaluru", budget: 500 });
const names = (await client.listTools()).tools.map((t) => t.name).sort().join();
check("exactly the 8 required tools", names === "add_to_cart,cancel_order,get_menu,place_order,preview_order,search_restaurants,track_order,view_cart", names);
check("get_menu R001 has 25 dishes", (await call("get_menu", { restaurant_id: "R001" })).dishes.length === 25);
check("add D0001", (await call("add_to_cart", { dish_id: "D0001" })).items?.length === 1);
check("made-up confirmation refused", (await call("place_order", { confirmation_id: "nope" })).error === "INVALID_CONFIRMATION");
const p = await call("preview_order");
const o = await call("place_order", { confirmation_id: p.confirmation_id });
check("order placed", o.status === "PLACED", JSON.stringify(o));
check("tracked", (await call("track_order", { order_id: o.order_id })).order_id === o.order_id);
check("cancelled", (await call("cancel_order", { order_id: o.order_id })).status === "CANCELLED");
const veg = await connect({ diet: "veg", allergens: ["tree_nut"], city: "Bengaluru", budget: 500 });
check("chicken blocked for a vegetarian", (await veg.call("add_to_cart", { dish_id: "D0002" })).error === "BLOCKED_FOR_SAFETY");
check("allergen blocked", (await veg.call("add_to_cart", { dish_id: "D0003" })).error === "BLOCKED_FOR_SAFETY");
const badDiet = await fetch(`${base}/api/eval/token`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ diet: "x", city: "Pune" }) });
check("bad profile gets a 400", badDiet.status === 400, String(badDiet.status));
console.log(failed ? `${failed} failed` : "All good");
process.exit(failed ? 1 : 0);
