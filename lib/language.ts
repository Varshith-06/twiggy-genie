const HINGLISH =
  /\b(hai|hain|haan|nahi|nahin|kya|kuch|mujhe|mera|meri|mere|aap|aapka|aapke|aapko|chahiye|chahenge|karo|karein|kar|karna|kardo|mangwa|mangwana|mangao|bhook|lagi|khana|accha|theek|thik|bhai|yaar|wala|wali|aur|ke|ki|ka|ko|se|mein|liye|dena|dikhao|batao|sasta|teekha|jaldi|abhi|hata|badal|raha|gaya|milega)\b/gi;

const SCRIPTS = [
  ["Hindi", "hi-IN", /[\u0900-\u097F]/],
  ["Bengali", "bn-IN", /[\u0980-\u09FF]/],
  ["Punjabi", "pa-IN", /[\u0A00-\u0A7F]/],
  ["Gujarati", "gu-IN", /[\u0A80-\u0AFF]/],
  ["Odia", "od-IN", /[\u0B00-\u0B7F]/],
  ["Tamil", "ta-IN", /[\u0B80-\u0BFF]/],
  ["Telugu", "te-IN", /[\u0C00-\u0C7F]/],
  ["Kannada", "kn-IN", /[\u0C80-\u0CFF]/],
  ["Malayalam", "ml-IN", /[\u0D00-\u0D7F]/],
] as const;

export type Language = "English" | "Hinglish" | (typeof SCRIPTS)[number][0];

export function languageOf(text: string): Language | null {
  const script = SCRIPTS.find(([, , re]) => re.test(text));
  if (script) return script[0];
  const words = text.match(/[a-z']+/gi)?.length ?? 0;
  const hits = text.match(HINGLISH)?.length ?? 0;
  if (hits >= 2 || (hits === 1 && words <= 4)) return "Hinglish";
  return words >= 3 ? "English" : null;
}

export const speechCode = (l: Language | null) => SCRIPTS.find(([name]) => name === l)?.[1] ?? "en-IN";

export function replyLanguage(userTexts: string[]): Language {
  for (const t of [...userTexts].reverse()) {
    const l = languageOf(t);
    if (l) return l;
  }
  return "English";
}

export function replyRule(l: Language): string {
  if (l === "English") return "Reply only in plain English. No Hindi or Hinglish words, except dish and restaurant names.";
  if (l === "Hinglish") return "Reply in natural Hinglish: Hindi in Latin letters, mixed with everyday English.";
  if (l === "Hindi") return "Reply in Devanagari script, in the user's own language (Hindi, or Marathi if that is what they wrote).";
  return `Reply in ${l}, in its own script.`;
}
