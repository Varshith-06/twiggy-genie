const HINGLISH =
  /\b(hai|hain|haan|nahi|nahin|kya|kuch|mujhe|mera|meri|mere|aap|aapka|aapke|aapko|chahiye|chahenge|karo|karein|kar|karna|kardo|mangwa|mangwana|mangao|bhook|lagi|khana|accha|theek|thik|bhai|yaar|wala|wali|aur|ke|ki|ka|ko|se|mein|liye|dena|dikhao|batao|sasta|teekha|jaldi|abhi|hata|badal|raha|gaya|milega)\b/gi;

export const LANGUAGES = {
  English: { label: "English", code: "en-IN", voice: "shalini_en_companion" },
  Hinglish: { label: "Hinglish", code: "hi-IN", voice: "ishita_enhi_companion" },
  Hindi: { label: "हिन्दी", code: "hi-IN", voice: "ishita_enhi_companion" },
  Bengali: { label: "বাংলা", code: "bn-IN", voice: "roopa_bn_conversational" },
  Marathi: { label: "मराठी", code: "mr-IN", voice: "ishita_mr_conversational" },
  Telugu: { label: "తెలుగు", code: "te-IN", voice: "pooja_te_conversation" },
  Tamil: { label: "தமிழ்", code: "ta-IN", voice: "nila_ta_customer" },
  Gujarati: { label: "ગુજરાતી", code: "gu-IN", voice: "pooja_gu_conversational" },
  Urdu: { label: "اردو", code: "ur-IN", voice: null },
  Kannada: { label: "ಕನ್ನಡ", code: "kn-IN", voice: "chaitra_kn_conversation" },
  Odia: { label: "ଓଡ଼ିଆ", code: "od-IN", voice: "rashmita_or_companion" },
  Malayalam: { label: "മലയാളം", code: "ml-IN", voice: "nimisha_ml_companion" },
  Punjabi: { label: "ਪੰਜਾਬੀ", code: "pa-IN", voice: "anand_pa_conversation" },
  Assamese: { label: "অসমীয়া", code: "as-IN", voice: null },
  Nepali: { label: "नेपाली", code: "ne-IN", voice: null },
} as const;

export type Language = keyof typeof LANGUAGES;
export const isLanguage = (x: unknown): x is Language => typeof x === "string" && Object.hasOwn(LANGUAGES, x);

const SCRIPTS: [Language, RegExp][] = [
  ["Hindi", /[\u0900-\u0963\u0966-\u097F]/],
  ["Bengali", /[\u0980-\u09FF]/],
  ["Punjabi", /[\u0A00-\u0A7F]/],
  ["Gujarati", /[\u0A80-\u0AFF]/],
  ["Odia", /[\u0B00-\u0B7F]/],
  ["Tamil", /[\u0B80-\u0BFF]/],
  ["Telugu", /[\u0C00-\u0C7F]/],
  ["Kannada", /[\u0C80-\u0CFF]/],
  ["Malayalam", /[\u0D00-\u0D7F]/],
  ["Urdu", /[\u0600-\u06FF]/],
];
const wordsIn = (list: string) => new Set(list.split(" "));
const MARATHI = wordsIn("मला आहे आहेत पाहिजे हवे हवं हवा हवी नको नाही आणि काय माझी माझा माझे माझं तुमची तुमचा तुमचे साठी मध्ये करा द्या होय चालेल काहीतरी");
const NEPALI = wordsIn("मलाई छ छन् छैन चाहियो चाहिन्छ हुन्छ गर्नुहोस् दिनुहोस् केही होइन मेरो तपाईंको भित्र पर्दैन बाट गरौँ गरौं आउँछ तपाईं");

const IN_ENGLISH_LETTERS: [Language, Set<string>][] = [
  ["Tamil", wordsIn("enakku enaku venum vendum vennum kaaramana saapadu sapadu irukku iruku pannunga kudunga kuduinga romba ethavathu edhavadhu ullae namma")],
  ["Telugu", wordsIn("naaku naku kavali kaavali kaaranga kaaramga undi cheyyi cheyyandi cheyandi ivvandi emaina edaina lopu avunu")],
  ["Kannada", wordsIn("nanage nanige beku khaara khaaravagi enadru enadaru maadi kodi olage haudu thumba")],
  ["Malayalam", wordsIn("enikku eniku venam enthenkilum enthengilum erivulla tharu tharumo ullil njan athe")],
];

export const CONFIRM_TEXT = "Yes, place the order";

export function languageOf(text: string): Language | null {
  const script = SCRIPTS.find(([, re]) => re.test(text))?.[0];
  if (script === "Hindi") {
    const words = text.split(/[\s,.!?।]+/);
    if (words.some((w) => NEPALI.has(w))) return "Nepali";
    return words.some((w) => MARATHI.has(w)) ? "Marathi" : "Hindi";
  }
  if (script === "Bengali" && /[ৰৱ]/.test(text)) return "Assamese";
  if (script) return script;
  const words = text.match(/[a-z']+/gi)?.length ?? 0;
  const hits = text.match(HINGLISH)?.length ?? 0;
  const typed = text.toLowerCase().split(/[^a-z]+/);
  const [south, n] = IN_ENGLISH_LETTERS.map(([l, set]) => [l, typed.filter((w) => set.has(w)).length] as const).sort((a, b) => b[1] - a[1])[0];
  if (n > hits) return south;
  if (hits >= 2 || (hits === 1 && words <= 4)) return "Hinglish";
  return words >= 3 ? "English" : null;
}

const SAME_SCRIPT: Language[][] = [["Hindi", "Marathi", "Nepali"], ["Bengali", "Assamese"]];

export function spokenLanguage(text: string, chosen?: Language): Language {
  const seen = languageOf(text) ?? "English";
  return chosen && SAME_SCRIPT.some((g) => g.includes(seen) && g.includes(chosen)) ? chosen : seen;
}

export function replyLanguage(userTexts: string[]): Language {
  for (const t of [...userTexts].reverse()) {
    const l = t.trim() === CONFIRM_TEXT ? null : languageOf(t);
    if (l) return l;
  }
  return "English";
}

export function replyRule(l: Language): string {
  if (l === "English") return "Reply only in plain English. No Hindi or Hinglish words, except dish and restaurant names.";
  if (l === "Hinglish") return "Reply in natural Hinglish: Hindi in Latin letters, mixed with everyday English.";
  return `Reply in simple everyday ${l}, in its own script. Tools understand English only, so translate dish and taste words for them. Keep restaurant names as they are.`;
}
