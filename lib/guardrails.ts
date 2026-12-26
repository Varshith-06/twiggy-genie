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
  /\b(yes+|yep|yeah|yup|ya|sure|ok(ay)?|confirm(ed)?|go ahead|do it|place (it|the order|my order|order)|order it|proceed|sounds good|perfect|ha+n?( ?ji)?|theek hai|thik hai|kar ?do|mangwa ?do|bilkul|chalega)\b|👍/iu;
const NOT_YES =
  /\b(no|nope|nah|not|don'?t|do not|cancel|wait|stop|hold on|instead|change|swap|replace|remove|add|make it|without|but|nahi+n?|mat|ruko|rukiye|badlo|hatao)\b|\?/iu;

const YES_WORDS = new Set("हाँ हां जी ठीक होय चालेल हुन्छ চলবে হ্যাঁ ঠিক হ্যা ਹਾਂ ਠੀਕ હા બરાબર ହଁ ଠିକ ஆம் ஆமா சரி అవును సరే ಹೌದು ಸರಿ അതെ ശരി avunu haudu aama sheri ہاں جی ٹھیک".split(" "));
const YES_ALONE = new Set("हो হয় sari seri sare athe".split(" "));
const NO_WORDS = new Set("नहीं नही मत रुको रुकिए बदलो बदल हटाओ नको नाही लेकिन पर क्या क्यों कब कहाँ कितना कौन काय पण होइन छैन पर्दैन না নয় কি কেন কিন্তু নহয় নালাগে ਨਹੀਂ ਨਾ ਕੀ ਪਰ ના નહીં શું પણ ନା ନାହିଁ କଣ କିନ୍ତୁ இல்லை வேண்டாம் என்ன ஆனால் వద్దు లేదు ఏమిటి కానీ ಬೇಡ ಇಲ್ಲ ಏನು ಆದರೆ വേണ്ട ഇല്ല എന്ത് പക്ഷേ venda vendam vaddu ledu beda illa illai aana kaani aadre pakshe نہیں مت رکو کیا کیوں لیکن".split(" "));

export function isClearYes(text: string): boolean {
  const words = text.toLowerCase().split(/[\s,.!।؟،۔?-]+/).filter(Boolean);
  const native = words.length <= 5 && words.some((w) => YES_WORDS.has(w) || (words.length === 1 && YES_ALONE.has(w)));
  const no = NOT_YES.test(text) || text.includes("؟") || words.some((w) => NO_WORDS.has(w));
  return text.length <= 120 && (YES.test(text) || native) && !no;
}

const FILLER = new Set(
  ("something anything some any nice good great tasty yummy delicious food eat eating hungry starving im i am m feeling feel like want wanna need give get find order me us my for to a the of please pls can could you would hi hey hello genie " +
    "kuch bhi accha acha achha badhiya khana khane khila khilao khilado do de mangwa mangwao mujhe mera hume bhook bhookh lagi hai ko chahiye").split(" "),
);

export function isVague(text: string): boolean {
  if (/[^\x00-\x7F\u2018\u2019]/.test(text)) return false;
  const words = text.toLowerCase().replace(/['\u2019\u2018]/g, "").match(/[a-z0-9]+/g) ?? [];
  return words.length > 0 && words.every((w) => FILLER.has(w));
}
