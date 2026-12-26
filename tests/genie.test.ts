import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { expect, test } from "vitest";
import { startGenie } from "@/lib/agent";
import { db } from "@/lib/db";
import { CONFIRM_TEXT, languageOf, replyLanguage } from "@/lib/language";
import { findDish, makeUser } from "./helpers";

const usage = { inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined }, outputTokens: { total: 1, text: 1, reasoning: undefined } };
type Step = { tool: string; args?: object | ((prompt: string) => object) } | string;

function scripted(steps: Step[]) {
  let n = 0;
  return new MockLanguageModelV4({
    doStream: async ({ prompt }) => {
      const s = steps[n++] ?? "done";
      const args = typeof s === "string" ? undefined : typeof s.args === "function" ? s.args(JSON.stringify(prompt)) : (s.args ?? {});
      const chunks: any[] = typeof s === "string"
        ? [{ type: "text-start", id: "t" }, { type: "text-delta", id: "t", delta: s }, { type: "text-end", id: "t" }]
        : [{ type: "tool-call", toolCallId: `c${n}`, toolName: s.tool, input: JSON.stringify(args) }];
      return { stream: simulateReadableStream({ chunks: [...chunks, { type: "finish", finishReason: { unified: typeof s === "string" ? "stop" : "tool-calls", raw: undefined }, usage }] }) };
    },
  });
}
const lastId = (prompt: string) => ({ confirmation_id: prompt.match(/cnf_[\w-]+/g)!.at(-1) });

test("a rogue model still can't order without a yes in a later message", async () => {
  const user = await makeUser();
  const orders = async () => (await db()`select count(*)::int c from orders where user_id = ${user.id}`)[0].c;
  const dish = findDish((d) => d.price < 400);
  const turn = async (text: string, steps: Step[]) => {
    const r = await startGenie({ user, lastUserText: text, messages: [{ role: "user", content: text }], model: scripted(steps) });
    await r.consumeStream();
    return JSON.stringify(await r.steps);
  };
  expect(await turn("yes", [{ tool: "add_to_cart", args: { dish_id: dish.id } }, { tool: "preview_order" }, { tool: "place_order", args: lastId }])).toContain("AWAITING_USER");
  expect(await orders()).toBe(0);
  expect(await turn("how long will it take?", [{ tool: "place_order", args: lastId }])).toContain("AWAITING_USER");
  expect(await orders()).toBe(0);
  await turn("haan kar do", [{ tool: "place_order", args: lastId }]);
  expect(await orders()).toBe(1);
});

test("add and preview called together run in order", async () => {
  const user = await makeUser();
  const model = new MockLanguageModelV4({
    doStream: async ({ prompt }) => {
      const done = prompt.some((m) => m.role === "tool");
      const chunks: any[] = done
        ? [{ type: "text-start", id: "t" }, { type: "text-delta", id: "t", delta: "ok" }, { type: "text-end", id: "t" }]
        : [
            { type: "tool-call", toolCallId: "a", toolName: "add_to_cart", input: JSON.stringify({ dish_id: findDish((d) => d.price < 400).id }) },
            { type: "tool-call", toolCallId: "b", toolName: "preview_order", input: "{}" },
          ];
      return { stream: simulateReadableStream({ chunks: [...chunks, { type: "finish", finishReason: { unified: done ? "stop" : "tool-calls", raw: undefined }, usage }] }) };
    },
  });
  const r = await startGenie({ user, lastUserText: "dosa", messages: [{ role: "user", content: "dosa" }], model });
  await r.consumeStream();
  const out = JSON.stringify(await r.steps);
  expect(out).toContain("cnf_");
  expect(out).not.toContain("EMPTY_CART");
});

test("reply language follows the user", () => {
  expect(languageOf("kuch spicy mangwa do, 300 ke andar")).toBe("Hinglish");
  expect(languageOf("मुझे कुछ तीखा चाहिए")).toBe("Hindi");
  expect(languageOf("எனக்கு பிரியாணி வேண்டும்")).toBe("Tamil");
  expect(languageOf("enakku kaaram venum, 300 rubaiku ullae")).toBe("Tamil");
  expect(languageOf("naaku spicy biryani kavali")).toBe("Telugu");
  expect(languageOf("nanage masala dosa beku")).toBe("Kannada");
  expect(languageOf("enikku oru biryani venam")).toBe("Malayalam");
  expect(languageOf("मला काहीतरी तिखट पाहिजे")).toBe("Marathi");
  expect(languageOf("मलाई केही पिरो चाहियो")).toBe("Nepali");
  expect(languageOf("Sweet Corner 85 बाट छान्दैछु। यो अर्डर गरौँ?")).toBe("Nepali");
  expect(languageOf("মোক কিবা জলা খাব লাগে, ৩০০ টকাৰ ভিতৰত")).toBe("Assamese");
  expect(languageOf("مجھے کچھ تیکھا چاہیے")).toBe("Urdu");
  expect(replyLanguage(["எனக்கு பிரியாணி வேண்டும்", CONFIRM_TEXT])).toBe("Tamil");
  expect(languageOf("order 10 paneer biryanis for the office")).toBe("English");
  expect(replyLanguage(["kuch meetha mangwa do", "ok"])).toBe("Hinglish");
  expect(replyLanguage(["kuch meetha mangwa do", "yes, place the order"])).toBe("English");
});

test("a vague first message can only be answered with a question", async () => {
  const choices: unknown[] = [];
  const model = new MockLanguageModelV4({
    doStream: async ({ toolChoice }) => {
      choices.push(toolChoice?.type);
      return { stream: simulateReadableStream({ chunks: [{ type: "text-start", id: "t" }, { type: "text-delta", id: "t", delta: "Spicy or sweet?" }, { type: "text-end", id: "t" }, { type: "finish", finishReason: { unified: "stop", raw: undefined }, usage }] as any[] }) };
    },
  });
  const user = await makeUser({});
  for (const texts of [["something nice"], ["masala dosa"], ["something nice", "anything good"]])
    await (await startGenie({ user, model, lastUserText: texts.at(-1)!, messages: texts.map((content) => ({ role: "user" as const, content })) })).consumeStream();
  expect(choices).toEqual(["none", "auto", "auto"]);
});
