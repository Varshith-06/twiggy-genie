import { rateLimit, requireUser } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { handle } from "@/lib/http";
import { transcribe } from "@/lib/voice";

export const maxDuration = 30;

export const POST = (req: Request) => handle(async () => {
  const user = await requireUser(req);
  await rateLimit(`listen:${user.id}`, 150, 86_400);
  const type = req.headers.get("content-type") ?? "";
  const audio = await req.blob();
  if (!type.startsWith("audio/") || !audio.size || audio.size > 2_000_000)
    throw new AppError("INVALID_AUDIO", "That recording couldn't be used. Keep it under 30 seconds.");
  const script = new URL(req.url).searchParams.get("script") === "native" ? "native" : "latin";
  return { text: await transcribe(new Blob([audio], { type }), script) };
});
