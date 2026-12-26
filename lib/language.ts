const HINGLISH =
  /\b(hai|hain|haan|nahi|nahin|kya|kuch|mujhe|mera|meri|mere|aap|aapka|aapke|aapko|chahiye|chahenge|karo|karein|kar|karna|kardo|mangwa|mangwana|mangao|bhook|lagi|khana|accha|theek|thik|bhai|yaar|wala|wali|aur|ke|ki|ka|ko|se|mein|liye|dena|dikhao|batao|sasta|teekha|jaldi|abhi|hata|badal|raha|gaya|milega)\b/gi;

export type Language = "English" | "Hinglish" | "Hindi";

export function languageOf(text: string): Language | null {
  if (/[\u0900-\u097F]/.test(text)) return "Hindi";
  const words = text.match(/[a-z']+/gi)?.length ?? 0;
  const hits = text.match(HINGLISH)?.length ?? 0;
  if (hits >= 2 || (hits === 1 && words <= 4)) return "Hinglish";
  return words >= 3 ? "English" : null;
}

export function replyLanguage(userTexts: string[]): Language {
  for (const t of [...userTexts].reverse()) {
    const l = languageOf(t);
    if (l) return l;
  }
  return "English";
}
