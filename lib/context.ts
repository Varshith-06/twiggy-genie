import { CITIES } from "./profile";

export type Moment = { time: string; slot: string; weather: string | null };

function slotFor(h: number) {
  if (h >= 5 && h < 11) return "breakfast";
  if (h >= 11 && h < 16) return "lunch";
  if (h >= 16 && h < 19) return "evening snack";
  if (h >= 19 && h < 23) return "dinner";
  return "late-night";
}

function describe(code: number, temp: number) {
  if (code >= 51) return "rainy";
  if (temp >= 33) return "hot";
  if (temp <= 17) return "chilly";
  return "mild";
}

async function weatherIn(city: string): Promise<string | null> {
  try {
    const { lat, lng } = CITIES[city][0];
    const r = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code`,
      { signal: AbortSignal.timeout(2500), next: { revalidate: 1800 } } as RequestInit,
    );
    const { current } = await r.json();
    return describe(current.weather_code, current.temperature_2m);
  } catch (e) {
    console.warn("weather:", e instanceof Error ? e.message : e);
    return null;
  }
}

export async function momentIn(city: string, now = new Date()): Promise<Moment> {
  const time = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", hour: "numeric", minute: "2-digit" }).format(now);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hourCycle: "h23" }).format(now));
  return { time, slot: slotFor(hour), weather: await weatherIn(city) };
}

const IDEAS: Record<string, string[]> = {
  breakfast: ["Idli or dosa for breakfast", "A light breakfast under ₹200"],
  lunch: ["A filling thali for lunch", "A healthy lunch under ₹300"],
  "evening snack": ["Chaat for the evening", "Something crunchy under ₹200"],
  dinner: ["Biryani for dinner", "North Indian dinner under ₹400"],
  "late-night": ["Quick late-night bite", "Something sweet, it's late"],
};
const WEATHER_IDEAS: Record<string, string> = {
  rainy: "It's raining. Something hot and spicy?",
  hot: "It's hot out. Something light and cool?",
  chilly: "It's chilly. Something warm and hearty?",
};

export function ideasFor(m: Moment, usual?: string) {
  return [
    ...(usual ? [`My usual ${usual}`] : []),
    ...(m.weather && WEATHER_IDEAS[m.weather] ? [WEATHER_IDEAS[m.weather]] : []),
    ...IDEAS[m.slot],
    "Kuch spicy mangwa do, 300 ke andar",
  ].slice(0, 4);
}
