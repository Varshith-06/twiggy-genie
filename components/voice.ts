"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { problem } from "./api";

const MAX_SECONDS = 28;
const PAUSE_MS = 2500;

async function check(res: Response) {
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.message ?? "Voice isn't working right now. You can type instead.");
  return res;
}

export function useVoice(onText: (t: string) => void) {
  const [supported, setSupported] = useState(false);
  const [state, setState] = useState<"idle" | "recording" | "working">("idle");
  const [level, setLevel] = useState(0);
  const [speaking, setSpeaking] = useState<string | null>(null);
  const [error, setError] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const turn = useRef(0);
  const cb = useRef(onText);
  cb.current = onText;

  const hush = useCallback(() => {
    turn.current++;
    audio.current?.pause();
    setSpeaking(null);
  }, []);

  useEffect(() => {
    setSupported(typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia);
    audio.current = new Audio();
    return () => {
      audio.current?.pause();
      if (recorder.current?.state === "recording") {
        recorder.current.onstop = null;
        recorder.current.stop();
        recorder.current.stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const stop = useCallback(() => { if (recorder.current?.state === "recording") recorder.current.stop(); }, []);

  const record = useCallback(async (language: string) => {
    hush();
    setError("");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch {
      return setError("Allow microphone access in your browser to talk to Genie.");
    }
    const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
    const rec = (recorder.current = new MediaRecorder(stream, type ? { mimeType: type } : undefined));
    const chunks: Blob[] = [];
    const ctx = new AudioContext();
    const meter = ctx.createAnalyser();
    ctx.createMediaStreamSource(stream).connect(meter);
    const samples = new Float32Array(meter.fftSize);
    const started = Date.now();
    let lastLoud = 0;
    const timer = setInterval(() => {
      meter.getFloatTimeDomainData(samples);
      const loudness = Math.sqrt(samples.reduce((s, x) => s + x * x, 0) / samples.length);
      setLevel(Math.min(1, loudness * 8));
      if (loudness > 0.02) lastLoud = Date.now();
      if ((lastLoud && Date.now() - lastLoud > PAUSE_MS) || Date.now() - started > MAX_SECONDS * 1000) stop();
    }, 100);

    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.onstop = async () => {
      clearInterval(timer);
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close();
      setLevel(0);
      setState("working");
      try {
        const blob = new Blob(chunks, { type: rec.mimeType });
        const res = await check(await fetch(`/api/voice/transcribe?language=${language}`, { method: "POST", headers: { "Content-Type": blob.type }, body: blob }));
        const { text } = await res.json();
        if (text) cb.current(text);
        else setError("Didn't catch that. Tap the mic and try again.");
      } catch (e) {
        setError(problem(e));
      } finally {
        setState("idle");
      }
    };
    rec.start();
    setState("recording");
  }, [hush, stop]);

  const speak = useCallback(async (id: string, text: string, language: string) => {
    hush();
    if (!text) return;
    const mine = turn.current;
    setSpeaking(id);
    setError("");
    try {
      const res = await check(await fetch("/api/voice/speak", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, language }) }));
      const url = URL.createObjectURL(await res.blob());
      const el = audio.current!;
      if (mine !== turn.current) return URL.revokeObjectURL(url);
      el.src = url;
      el.onended = () => { URL.revokeObjectURL(url); setSpeaking(null); };
      await el.play();
    } catch (e) {
      if (mine !== turn.current) return;
      setSpeaking(null);
      if (!(e instanceof DOMException)) setError(problem(e));
    }
  }, [hush]);

  return { supported, state, level, speaking, error, record, stop, speak, hush };
}
