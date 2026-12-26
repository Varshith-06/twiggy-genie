import dishes from "@/data/dishes.json";
import { AppError } from "./errors";
import { languageOf, speechCode } from "./language";

const DISH_WORDS = JSON.stringify([...new Set(dishes.map((d) => d.name.replace(/ \(.*/, "")))].slice(0, 50));

const VOICES: Record<string, string> = {
  "en-IN": process.env.VOICE_ENGLISH || "simran_en_conversation",
  "hi-IN": "simran_hi_conversation",
  "bn-IN": "roopa_bn_conversational",
  "gu-IN": "pooja_gu_conversational",
  "kn-IN": "chaitra_kn_conversation",
  "ml-IN": "nimisha_ml_companion",
  "od-IN": "rashmita_or_companion",
  "pa-IN": "anand_pa_conversation",
  "ta-IN": "nila_ta_customer",
  "te-IN": "pooja_te_conversation",
};
const HINGLISH_VOICE = process.env.VOICE_HINGLISH || "simran_enhi_companion";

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

async function listen(audio: Blob, mode: "codemix" | "translit"): Promise<string> {
  const type = audio.type.split(";")[0] || "audio/webm";
  const form = new FormData();
  form.set("file", new File([audio], type.includes("mp4") ? "speech.mp4" : "speech.webm", { type }));
  form.set("model", "saaras:v4");
  form.set("mode", mode);
  form.set("language_code", "unknown");
  form.set("keyterms", DISH_WORDS);
  const { transcript } = await (await sarvam("/speech-to-text", form)).json();
  return String(transcript ?? "").trim();
}

export async function transcribe(audio: Blob, script: "latin" | "native"): Promise<string> {
  if (script === "native") return listen(audio, "codemix");
  const [mixed, latin] = await Promise.all([listen(audio, "codemix"), listen(audio, "translit")]);
  return languageOf(mixed) === "Hindi" ? latin : mixed;
}

export async function speak(raw: string): Promise<Response> {
  const text = raw.replace(/[*_#`]|\p{Extended_Pictographic}/gu, "").trim();
  const language = languageOf(text);
  let input = text.replace(/₹\s?([\d,]+)/g, "$1 rupees");
  let speaker = VOICES[speechCode(language)];
  let code = speechCode(language);
  if (language === "Hinglish") {
    const r = await sarvam("/transliterate", JSON.stringify({ input: text.slice(0, 1000), source_language_code: "hi-IN", target_language_code: "hi-IN", spoken_form: true }), true);
    input = (await r.json()).transliterated_text;
    speaker = HINGLISH_VOICE;
    code = "hi-IN";
  }
  const audio = await sarvam("/text-to-speech/stream", JSON.stringify({
    text: input.slice(0, 1000), language_code: code, model: "bulbul:v4-flash", speaker, output_audio_codec: "mp3", speech_sample_rate: 24000,
  }), true);
  return new Response(audio.body, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" } });
}
