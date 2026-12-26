# Twiggy Genie

Order food by chatting, from Twiggy's own site or from any assistant that speaks MCP. India AI Open, Round 2, AI Engineer (Build).

- **Live site:** https://twiggy-genie-zeta-vert.vercel.app
- **MCP endpoint:** `https://twiggy-genie-zeta-vert.vercel.app/mcp`

## Try it

- On the site, press **Try it without signing up** for a private guest account.
- Or log in with the shared demo account: `demo@twiggy.test` / `genie-demo`.

### Get a test token for MCP

```bash
curl -X POST https://twiggy-genie-zeta-vert.vercel.app/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
# {"token":"twg_..."}
```

Each call creates a fresh user with that profile. Send the token as `Authorization: Bearer twg_...`. For your own account, make a token on the Profile page.

### Connect a client

MCP Inspector: run `npx @modelcontextprotocol/inspector`, choose **Streamable HTTP**, enter the `/mcp` URL and add the `Authorization` header.

Cursor (`.cursor/mcp.json`):

```json
{ "mcpServers": { "twiggy": { "url": "https://twiggy-genie-zeta-vert.vercel.app/mcp", "headers": { "Authorization": "Bearer twg_..." } } } }
```

Claude Desktop, through the `mcp-remote` bridge:

```json
{ "mcpServers": { "twiggy": { "command": "npx", "args": ["-y", "mcp-remote", "https://twiggy-genie-zeta-vert.vercel.app/mcp", "--header", "Authorization:${AUTH}"], "env": { "AUTH": "Bearer twg_..." } } } }
```

## Run it locally

Needs Node 22 or newer. No Docker or Postgres install required.

```bash
npm install
cp .env.example .env.local     # add your Gemini key, and a Sarvam key for voice
npm run db:up                  # terminal 1: private Postgres on port 5433
npm run db:seed                # terminal 2
npm run dev                    # http://localhost:3000
```

| Command | What it does |
|---|---|
| `npm test` | Safety, ordering and rogue-model tests. Needs `db:up`, no AI key. |
| `npm run eval` | The 40 sample intents with the real model |
| `npm run smoke -- <url>` | Checks a running site as an outside MCP client |

## Feature status

| Requirement | Status |
|---|---|
| M1 Auth and profile | Done |
| M2 Commerce API | Done |
| M3 MCP server | Done |
| M4 Genie agent | Done |
| M5 Guardrails in code | Done |
| M6 Evals | Done, results below |
| G1 Streaming with tool trace | Done |
| G2 "My usual" from past orders | Done |
| G3 Live tracking in chat (SSE) | Done |
| Bonus: voice in and out | Done with Sarvam. Speech lands in the text box to check before sending |
| Bonus: Hinglish | Done, plus Tamil, Telugu, Kannada, Malayalam, Hindi, Bengali, Marathi, Gujarati, Punjabi and Odia by text and voice. Urdu, Assamese and Nepali work by text and mic, but have no reading voice |
| Bonus: group orders by link | Done |
| Bonus: time and weather suggestions | Done |

## Eval results

`npm run eval` plays each intent as a real conversation, including the "yes". Dishes are graded against the original dataset, not the app's own guardrail code.

<!-- evals -->
| Measure | Result |
|---|---|
| Intents run | 40 |
| Task success | 40/40 (100%) |
| Constraint violations | 0 |
| Runs that errored (counted as failures) | 0 |
| Average tool calls per intent | 3.1 |
| Reply time, median / 95th percentile | 2.9 s / 6.3 s |
| Average cost per intent at paid prices | $0.0040 |
| Models used | gemini-3.5-flash-lite |
| Date | 2026-12-26 |

No failures in this run.
<!-- /evals -->

The model isn't fully predictable, so scores move a little between runs. The full run before this one scored 39/40: for "chinese food, I am allergic to soy" in Hyderabad, Genie truthfully said there were no Chinese restaurants but didn't mention the allergy. A later partial run caught "something nice" filling the cart instead of asking. Better prompt wording didn't fix that reliably, so a code rule now does.

Reading the transcripts of an earlier 40/40 run showed two problems the checks had missed: Hinglish replies to English messages, and previews racing the cart update. The reply language is now chosen in code, tools run in order, and the eval checks language too.

Some intents ask for food that doesn't exist in that city: there is no soy-free vegetarian Chinese dish anywhere, and no paneer biryani in Pune. There, the right answer is to say so and offer something else.

## Choices worth knowing

- `is_open` alone decides whether a restaurant takes orders. `open_hours` is shown but not enforced, so tests give the same result at any hour.
- Prices are the full price: no delivery fee or tax, so "under ₹300" means exactly that.
- Restaurants deliver only within their own city.
- Going over the default budget gives a warning. Going over ₹2,000 needs a second yes.
- An allergen the menu isn't labelled for (mustard, say) is refused, because we couldn't honestly protect against it.
- A simulated delivery takes 5 minutes (`SIM_SECONDS`).

## AI usage log

- **Claude Code (Claude Opus 5.6)** wrote most of the code, tests and docs from the brief, working with me on the stack, design and features.
- **Gemini** (`gemini-3.5-flash-lite`, with `gemini-3.6-flash` as backup) runs Genie.
- **Sarvam** (`saaras:v4`, `bulbul:v4-flash`) turns speech into text and reads replies aloud.
