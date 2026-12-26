import { rateLimit, requireUser } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { body, handle } from "@/lib/http";
import { isLanguage } from "@/lib/language";
import { speak } from "@/lib/voice";

export const maxDuration = 30;

export const POST = (req: Request) => handle(async () => {
  const user = await requireUser(req);
  await rateLimit(`speak:${user.id}`, 100, 86_400);
  const input = await body(req);
  const text = String(input.text ?? "").trim();
  if (!text) throw new AppError("INVALID_BODY", "Nothing to read out.");
  return speak(text, isLanguage(input.language) ? input.language : undefined);
});
