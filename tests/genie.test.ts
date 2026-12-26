import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { expect, test } from "vitest";
import { startGenie } from "@/lib/agent";
import { db } from "@/lib/db";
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
