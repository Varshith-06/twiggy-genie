"use client";
import { useCallback, useEffect, useRef, useState } from "react";

const noop = () => {};

export function useVoice(onText: (t: string) => void) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState("");
  const [error, setError] = useState("");
  const rec = useRef<any>(null);
  const cb = useRef(onText);
  cb.current = onText;

  useEffect(() => {
    setSupported("SpeechRecognition" in window || "webkitSpeechRecognition" in window);
    return () => { rec.current?.abort(); window.speechSynthesis?.cancel(); };
  }, []);

  const listen = useCallback((lang: string) => {
    if (rec.current) return rec.current.stop();
    window.speechSynthesis?.cancel();
    const R = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
    const r = (rec.current = new R());
    r.lang = lang;
    r.interimResults = true;
    let text = "";
    r.onresult = (e: any) => { text = Array.from(e.results as any[]).map((x: any) => x[0].transcript).join(" "); setHeard(text); };
    r.onerror = (e: any) => {
      if (e.error === "not-allowed") setError("Allow microphone access in your browser to talk to Genie.");
      else if (e.error === "no-speech") setError("Didn't catch that. Tap the mic and try again.");
      else if (e.error !== "aborted") setError("Voice isn't working right now. You can type instead.");
    };
    r.onend = () => { rec.current = null; setListening(false); setHeard(""); if (text.trim()) cb.current(text.trim()); };
    setError("");
    setListening(true);
    r.start();
  }, []);

  const speak = useCallback((text: string) => {
    const s = window.speechSynthesis;
    if (!s || !text) return;
    s.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/[*_#]/g, "").replace(/₹\s?([\d,]+)/g, "$1 rupees"));
    u.lang = /[\u0900-\u097F]/.test(text) ? "hi-IN" : "en-IN";
    u.voice = s.getVoices().find((v) => v.lang.replace("_", "-") === u.lang) ?? null;
    s.speak(u);
  }, []);
  const hush = useCallback(() => (typeof window === "undefined" ? noop() : window.speechSynthesis?.cancel()), []);

  return { supported, listening, heard, error, listen, speak, hush };
}
