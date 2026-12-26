import { expect, test } from "vitest";
import intents from "@/data/intents.json";
import { blockedReasons, isClearYes, isVague } from "@/lib/guardrails";
import { travelMinutes } from "@/lib/geo";
import { statusAt, timeline } from "@/lib/lifecycle";
import { parseAllergens, parseCity, parseDiet } from "@/lib/profile";
import { searchTokens } from "@/lib/commerce";

test.each(["yes", "Yes please", "ok", "go ahead", "confirm", "haan", "haan ji kar do", "हाँ", "ठीक है", "Yes, place the order", "yup!", "जी हाँ, कर दो", "சரி", "అవును", "হ্যাঁ", "हो", "होय, चालेल", "हुन्छ", "ہاں جی", "Avunu", "seri", "haudu"])("yes: %s", (t) =>
  expect(isClearYes(t)).toBe(true));
test.each(["no", "yes but make it two", "wait", "is it spicy?", "nahi", "don't order it", "ok, remove the naan", "hmm", "नहीं", "something nice", "cancel", "yes, without onions", "", "सब्जी", "आलू की सब्जी", "हाँ लेकिन दो", "வேண்டாம்", "వద్దు", "क्या हो रहा है", "कैसे हो", "ठीक है पर दो चाहिए", "نہیں", "ٹھیک ہے؟", "नको", "seri illa", "vendam", "vaddu"])("not yes: %s", (t) =>
  expect(isClearYes(t)).toBe(false));

test("diet rules", () => {
  const d = (veg_type: string, jain_friendly = false, allergens: string[] = []) => ({ veg_type, jain_friendly, allergens });
  const ok = (diet: any, x: any, allergens: string[] = []) => blockedReasons(x, { diet, allergens }).length === 0;
  expect(ok("veg", d("veg"))).toBe(true);
  expect(ok("veg", d("egg"))).toBe(false);
  expect(ok("eggetarian", d("egg"))).toBe(true);
  expect(ok("eggetarian", d("nonveg"))).toBe(false);
  expect(ok("jain", d("veg"))).toBe(false);
  expect(ok("jain", d("veg", true))).toBe(true);
  expect(ok("nonveg", d("nonveg", false, ["soy"]), ["soy"])).toBe(false);
});

test("profile words are understood, unknown allergens are refused", () => {
  expect(parseAllergens(["Milk", "tree nuts", "Peanuts", "prawns"]).sort()).toEqual(["dairy", "peanut", "shellfish", "tree_nut"]);
  expect(parseAllergens(["eggs", "none"])).toEqual(["egg"]);
  expect(() => parseAllergens(["mustard"])).toThrow(/mustard/);
  expect(parseDiet("Non-Veg")).toBe("nonveg");
  expect(parseCity("bangalore")).toBe("Bengaluru");
  expect(() => parseCity("Paris")).toThrow();
});

test("status follows the clock", () => {
  const t0 = new Date("2026-12-26T12:00:00Z");
  const at = (s: number) => new Date(t0.getTime() + s * 1000);
  expect([0, 30, 100, 200, 301].map((s) => statusAt(t0, null, at(s)))).toEqual(["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]);
  expect(statusAt(t0, at(10), at(900))).toBe("CANCELLED");
  expect(timeline(t0, at(30), at(900)).map((e) => e.status)).toEqual(["PLACED", "ACCEPTED", "CANCELLED"]);
});

test("travel time and search words", () => {
  expect(travelMinutes({ lat: 12.97, lng: 77.6 }, { lat: 12.97, lng: 77.6 })).toBe(0);
  expect(travelMinutes({ lat: 12.97, lng: 77.6 }, { lat: 13.06, lng: 77.6 })).toBe(32);
  expect(searchTokens("order some spicy paneer biryanis please")).toEqual(["paneer", "biryani"]);
});

test("only requests with nothing to go on count as vague", () => {
  for (const t of ["something nice", "I'm hungry", "I\u2019m hungry", "kuch accha khila do", "get me some food please"]) expect(isVague(t)).toBe(true);
  for (const t of ["something spicy", "surprise me", "my usual", "yes", "make it two", "dosa", "something light for dinner", "food under 200", "நல்ல சாப்பாடு"]) expect(isVague(t)).toBe(false);
  expect([...new Set(intents.filter((i) => isVague(i.text)).map((i) => i.text))]).toEqual(["something nice"]);
});
