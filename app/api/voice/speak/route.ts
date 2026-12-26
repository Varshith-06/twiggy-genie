import { rateLimit, requireUser } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { body, handle } from "@/lib/http";
import { speak } from "@/lib/voice";

export const maxDuration = 30;

export const POST = (req: Request) => handle(async () => {
  const user = await requireUser(req);
  await rateLimit(`speak:${user.id}`, 100, 86_400);
  const text = String((await body(req)).text ?? "").trim();
  if (!text) throw new AppError("INVALID_BODY", "Nothing to read out.");
  return speak(text);
});
