import dishes from "@/data/dishes.json";
import { AppError } from "./errors";
import { LANGUAGES, spokenLanguage, type Language } from "./language";

const DISH_WORDS = JSON.stringify([...new Set(dishes.map((d) => d.name.replace(/ \(.*/, "")))].slice(0, 50));

async function sarvam(path: string, body: BodyInit, json = false): Promise<Response> {
  const key = process.env.SARVAM_API_KEY;
  if (!key) throw new AppError("VOICE_OFF", "Voice isn't set up on this site yet. You can type instead.", 503);
  const headers: Record<string, string> = { "api-subscription-key": key };
  if (json) headers["Content-Type"] = "application/json";
  const res = await fetch(`https://api.sarvam.ai${path}`, { method: "POST", headers, body, signal: AbortSignal.timeout(20_000) })
    .catch(() => null);
  if (res?.ok) return res;
  console.error("sarvam", path, res?.status, (await res?.text().catch(() => ""))?.slice(0, 300));
  throw new AppError("VOICE_FAILED", "Voice isn't working right now. You can type instead.", 502);
}

async function listen(audio: Blob, mode: "codemix" | "translit", code: string) {
  const type = audio.type.split(";")[0] || "audio/webm";
  const form = new FormData();
  form.set("file", new File([audio], type.includes("mp4") ? "speech.mp4" : "speech.webm", { type }));
  form.set("model", "saaras:v4");
  form.set("mode", mode);
  form.set("language_code", code);
  form.set("keyterms", DISH_WORDS);
  const r = await (await sarvam("/speech-to-text", form)).json();
  return { text: String(r.transcript ?? "").trim(), code: r.language_code };
}

export async function transcribe(audio: Blob, chosen?: Language): Promise<string> {
  if (chosen) return (await listen(audio, chosen === "Hinglish" ? "translit" : "codemix", LANGUAGES[chosen].code)).text;
  const [mixed, latin] = await Promise.all([listen(audio, "codemix", "unknown"), listen(audio, "translit", "unknown")]);
  return mixed.code === "hi-IN" ? latin.text : mixed.text;
}

export async function speak(raw: string, chosen?: Language): Promise<Response> {
  const text = raw.replace(/[*_#`]|\p{Extended_Pictographic}/gu, "").trim();
  const language = spokenLanguage(text, chosen);
  const { code, voice: speaker } = LANGUAGES[language];
  if (!speaker) throw new AppError("NO_VOICE", `Genie can't read ${language} aloud yet.`);
  let input = language === "English" || language === "Hinglish" ? text.replace(/₹\s?([\d,]+)/g, "$1 rupees") : text;
  if (language === "Hinglish") {
    const r = await sarvam("/transliterate", JSON.stringify({ input: text.slice(0, 1000), source_language_code: "hi-IN", target_language_code: "hi-IN", spoken_form: true }), true);
    input = (await r.json()).transliterated_text;
  }
  const audio = await sarvam("/text-to-speech/stream", JSON.stringify({
    text: input.slice(0, 1000), language_code: code, model: "bulbul:v4-flash", speaker, output_audio_codec: "mp3", speech_sample_rate: 24000,
  }), true);
  return new Response(audio.body, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" } });
}
