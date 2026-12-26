import { config } from "dotenv";
import { readFileSync } from "node:fs";
import bcrypt from "bcryptjs";
import postgres from "postgres";

config({ path: ".env.local", quiet: true });
const read = (f: string) => JSON.parse(readFileSync(`data/${f}.json`, "utf8"));

export async function seed(url: string) {
  const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
  try {
    await sql.unsafe(readFileSync("db/schema.sql", "utf8"));
    for (const [table, rows] of [["restaurants", read("restaurants")], ["dishes", read("dishes")]] as const) {
      const cols = Object.keys(rows[0]);
      const set = cols.filter((c) => c !== "id").map((c) => `${c} = excluded.${c}`).join(", ");
      for (let i = 0; i < rows.length; i += 500)
        await sql`insert into ${sql(table)} ${sql(rows.slice(i, i + 500), cols)}
                  on conflict (id) do update set ${sql.unsafe(set)}`;
    }
    await sql`insert into users ${sql({
      email: "demo@twiggy.test", password_hash: bcrypt.hashSync("genie-demo", 10), name: "Demo", diet: "veg", allergens: ["peanut"],
      city: "Bengaluru", address: "12 Demo Street, MG Road, Bengaluru", lat: 12.9756, lng: 77.605, budget: 500,
    })} on conflict (email) do nothing`;
    const [n] = await sql`select (select count(*)::int from restaurants) r, (select count(*)::int from dishes) d`;
    return n as unknown as { r: number; d: number };
  } finally {
    await sql.end();
  }
}

if (process.argv[1]?.endsWith("seed.ts")) {
  const n = await seed(process.env.DATABASE_URL!);
  console.log(`Seeded ${n.r} restaurants and ${n.d} dishes`);
}
