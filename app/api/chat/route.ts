import { convertToModelMessages, createUIMessageStreamResponse, toUIMessageStream, type UIMessage } from "ai";
import { rateLimit, requireUser } from "@/lib/auth";
import { startGenie } from "@/lib/agent";
import { AppError } from "@/lib/errors";
import { body, handle } from "@/lib/http";
import { isLanguage } from "@/lib/language";

export const maxDuration = 60;

export const POST = (req: Request) => handle(async () => {
  const user = await requireUser(req);
  const input = await body(req);
  const all = input.messages as UIMessage[];
  if (!Array.isArray(all) || JSON.stringify(all).length > 600_000) throw new AppError("INVALID_BODY", "That chat is too long. Start a new one.");
  const messages = all.filter((m) => m.role === "user" || m.role === "assistant").slice(-16);
  while (messages.length && messages[0].role !== "user") messages.shift();
  const last = messages.at(-1);
  if (last?.role !== "user") throw new AppError("INVALID_BODY", "Say something first.");
  const lastUserText = last.parts.map((p) => (p.type === "text" ? p.text : "")).join(" ").trim();
  if (!lastUserText || lastUserText.length > 1000) throw new AppError("INVALID_BODY", "Keep messages under 1,000 characters.");
  await rateLimit(`chat:${user.id}`, 15, 60);
  await rateLimit(`chat-day:${user.id}`, 200, 86_400);

  const result = await startGenie({
    user, lastUserText, language: isLanguage(input.language) ? input.language : undefined, abortSignal: req.signal,
    messages: await convertToModelMessages(messages, { ignoreIncompleteToolCalls: true }),
  });
  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      sendReasoning: false,
      onError: () => "Genie couldn't reach its brain just now. Your cart is safe, so please try again.",
    }),
  });
});
