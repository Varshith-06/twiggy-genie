import { AppError } from "./errors";

export const DIETS = ["veg", "jain", "eggetarian", "nonveg"] as const;
export type Diet = (typeof DIETS)[number];

export const ALLERGENS = ["peanut", "tree_nut", "dairy", "gluten", "soy", "egg", "shellfish"] as const;

export type User = {
  id: string;
  email: string | null;
  name: string;
  diet: Diet;
  allergens: string[];
  city: string;
  address: string;
  lat: number;
  lng: number;
  budget: number;
};

export const USER_COLS = ["id", "email", "name", "diet", "allergens", "city", "address", "lat", "lng", "budget"];

type Area = { name: string; lat: number; lng: number };
export const CITIES: Record<string, Area[]> = {
  Bengaluru: [
    { name: "MG Road", lat: 12.9756, lng: 77.605 },
    { name: "Indiranagar", lat: 12.9719, lng: 77.6412 },
    { name: "Koramangala", lat: 12.9352, lng: 77.6245 },
    { name: "Jayanagar", lat: 12.9308, lng: 77.5838 },
    { name: "Malleshwaram", lat: 13.0031, lng: 77.5643 },
  ],
  Mumbai: [
    { name: "Bandra Kurla Complex", lat: 19.0607, lng: 72.8636 },
    { name: "Bandra West", lat: 19.0596, lng: 72.8295 },
    { name: "Dadar", lat: 19.0178, lng: 72.8478 },
    { name: "Andheri East", lat: 19.1136, lng: 72.8697 },
    { name: "Chembur", lat: 19.0522, lng: 72.9005 },
  ],
  Delhi: [
    { name: "Connaught Place", lat: 28.6315, lng: 77.2167 },
    { name: "Karol Bagh", lat: 28.6519, lng: 77.1909 },
    { name: "Hauz Khas", lat: 28.5494, lng: 77.2001 },
    { name: "Lajpat Nagar", lat: 28.5677, lng: 77.2433 },
    { name: "Civil Lines", lat: 28.6814, lng: 77.2226 },
  ],
  Hyderabad: [
    { name: "Khairatabad", lat: 17.4126, lng: 78.462 },
    { name: "Banjara Hills", lat: 17.4156, lng: 78.4347 },
    { name: "Charminar", lat: 17.3616, lng: 78.4747 },
    { name: "Secunderabad", lat: 17.4399, lng: 78.4983 },
    { name: "Dilsukhnagar", lat: 17.3688, lng: 78.5247 },
  ],
  Chennai: [
    { name: "Egmore", lat: 13.0732, lng: 80.2609 },
    { name: "T Nagar", lat: 13.0418, lng: 80.2341 },
    { name: "Mylapore", lat: 13.0368, lng: 80.2676 },
    { name: "Anna Nagar", lat: 13.085, lng: 80.2101 },
    { name: "Perambur", lat: 13.1143, lng: 80.2329 },
  ],
  Pune: [
    { name: "Shivajinagar", lat: 18.5308, lng: 73.8475 },
    { name: "Koregaon Park", lat: 18.5362, lng: 73.8939 },
    { name: "Kothrud", lat: 18.5074, lng: 73.8077 },
    { name: "Swargate", lat: 18.5018, lng: 73.8636 },
    { name: "Hadapsar", lat: 18.5089, lng: 73.926 },
  ],
};

const DIET_ALIASES: Record<string, Diet> = {
  veg: "veg", vegetarian: "veg", jain: "jain", egg: "eggetarian", eggetarian: "eggetarian",
  eggitarian: "eggetarian", nonveg: "nonveg", nonvegetarian: "nonveg", any: "nonveg",
};
const CITY_ALIASES: Record<string, string> = {
  bangalore: "Bengaluru", bombay: "Mumbai", newdelhi: "Delhi", madras: "Chennai", poona: "Pune",
};
const ALLERGEN_ALIASES: Record<string, string[]> = {
  nut: ["peanut", "tree_nut"], groundnut: ["peanut"], treenut: ["tree_nut"],
  cashew: ["tree_nut"], almond: ["tree_nut"], walnut: ["tree_nut"], pistachio: ["tree_nut"],
  milk: ["dairy"], lactose: ["dairy"], wheat: ["gluten"], soya: ["soy"], soybean: ["soy"],
  prawn: ["shellfish"], shrimp: ["shellfish"], crab: ["shellfish"],
};

const squash = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");

export function parseDiet(v: unknown): Diet {
  const d = DIET_ALIASES[squash(String(v ?? ""))];
  if (!d) throw new AppError("INVALID_PROFILE", `diet must be one of: ${DIETS.join(", ")}`);
  return d;
}

export function parseCity(v: unknown): string {
  const s = squash(String(v ?? ""));
  const c = CITY_ALIASES[s] ?? Object.keys(CITIES).find((k) => squash(k) === s);
  if (!c) throw new AppError("INVALID_PROFILE", `city must be one of: ${Object.keys(CITIES).join(", ")}`);
  return c;
}

export function parseAllergens(v: unknown): string[] {
  if (v == null) return [];
  if (!Array.isArray(v)) throw new AppError("INVALID_PROFILE", "allergens must be a list");
  const out = new Set<string>();
  for (const raw of v) {
    const s = squash(String(raw));
    if (!s || s === "none") continue;
    const forms = [s, s.replace(/s$/, "")];
    const known = ALLERGENS.find((a) => forms.includes(squash(a)));
    const alias = forms.map((f) => ALLERGEN_ALIASES[f]).find(Boolean);
    if (known) out.add(known);
    else if (alias) alias.forEach((a) => out.add(a));
    else
      throw new AppError(
        "UNSUPPORTED_ALLERGEN",
        `We can't check menus for "${String(raw).slice(0, 40)}". Supported: ${ALLERGENS.join(", ")}`,
      );
  }
  return [...out];
}

export function parseBudget(v: unknown, fallback = 500): number {
  if (v == null || v === "") return fallback;
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n) || n < 1 || n > 100_000)
    throw new AppError("INVALID_PROFILE", "budget must be between 1 and 100000 rupees");
  return n;
}

export function locate(city: string, area?: unknown): Area {
  return CITIES[city].find((a) => a.name === area) ?? CITIES[city][0];
}
