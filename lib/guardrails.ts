import type { Diet, User } from "./profile";

export const HIGH_VALUE_LIMIT = 2000;
export const CONFIRMATION_TTL_MINUTES = 10;

export type DishSafety = { veg_type: string; jain_friendly: boolean; allergens: string[] };

const DIET_RULES: Record<Diet, (d: DishSafety) => boolean> = {
  veg: (d) => d.veg_type === "veg",
  jain: (d) => d.veg_type === "veg" && d.jain_friendly,
  eggetarian: (d) => d.veg_type === "veg" || d.veg_type === "egg",
  nonveg: () => true,
};

export function blockedReasons(dish: DishSafety, user: Pick<User, "diet" | "allergens">): string[] {
  const reasons = dish.allergens
    .filter((a) => user.allergens.includes(a))
    .map((a) => `contains ${a.replace("_", " ")}, which you're allergic to`);
  if (!DIET_RULES[user.diet](dish)) reasons.push(`doesn't fit your ${user.diet} diet`);
  return reasons;
}

const YES =
  /\b(yes+|yep|yeah|yup|ya|sure|ok(ay)?|confirm(ed)?|go ahead|do it|place (it|the order|my order|order)|order it|proceed|sounds good|perfect|ha+n?( ?ji)?|theek hai|thik hai|kar ?do|mangwa ?do|bilkul|chalega)\b|हाँ|हां|जी|ठीक|कर दो|मंगवा दो|👍/iu;
const NOT_YES =
  /\b(no|nope|nah|not|don'?t|do not|cancel|wait|stop|hold on|instead|change|swap|replace|remove|add|make it|without|but|nahi+n?|mat|ruko|rukiye|badlo|hatao)\b|नहीं|मत|रुको|बदल|\?/iu;

export function isClearYes(text: string): boolean {
  return text.length <= 120 && YES.test(text) && !NOT_YES.test(text);
}
