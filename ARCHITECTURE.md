# Architecture

```mermaid
flowchart LR
  A[Claude, Cursor, Inspector] -->|Bearer token| M["/mcp<br/>Streamable HTTP"]
  W[Web app] -->|chat| G[Genie agent]
  W -->|buttons| R[REST API]
  F[Friend with a link] --> R
  G -->|in-process MCP client| T[MCP server: 8 tools]
  M --> T
  T --> C["lib/commerce.ts<br/>every rule lives here"]
  R --> C
  C --> P[(Postgres)]
  G --> L[Gemini]
  W -->|voice| V[Sarvam]
```

One Next.js app. Every path to an order goes through `lib/commerce.ts`, so no client can skip a rule. Genie is an ordinary MCP client of the same server that outside assistants use.

| File | Job |
|---|---|
| `lib/guardrails.ts` | Diet and allergy rules, the ₹2,000 limit, what counts as a clear yes |
| `lib/commerce.ts` | Search, cart, preview, place, track, cancel, group orders |
| `lib/mcp.ts` | The 8 tools and their schemas |
| `lib/agent.ts` | Genie's prompt, model and tool connection |
| `lib/language.ts` | The 15 languages, and which one to reply in |
| `lib/voice.ts` | Speech to text and text to speech |
| `lib/lifecycle.ts` | The order-status simulator |
| `lib/auth.ts` | Accounts, sessions, tokens, rate limits |

## Data model

```mermaid
erDiagram
  users ||--o{ tokens : has
  users ||--o| carts : has
  carts ||--o{ cart_items : holds
  users ||--o{ confirmations : previews
  users ||--o{ orders : places
  orders ||--o{ order_items : contains
  confirmations |o--o| orders : becomes
  restaurants ||--o{ dishes : serves
```

Passwords use bcrypt. Session and MCP tokens are random, and only their SHA-256 hash is stored. Every cart and order query filters by the signed-in user's id, and no tool accepts a user id.

## Why the confirmation id lives in code

A prompt can be argued with; a database row can't. `preview_order` stores a row holding a hash of exactly what was shown: dishes, quantities, prices and address. `place_order` runs in one transaction that locks the row and checks that it:

1. belongs to this user, is unused and is under 10 minutes old
2. still matches the cart, so any change means a new preview
3. passes the diet, allergy and open-restaurant checks again
4. is a second-stage id if the total is above ₹2,000. The first call returns a new id instead of ordering

The lock also means five simultaneous clicks make one order.

An outside assistant could still call preview and place back to back, because the server can't see its conversation. In Genie we can, so two more checks run in code: the id must come from an earlier turn, and the user's latest message must be a clear yes. `tests/genie.test.ts` proves this with a model scripted to misbehave.

## Planted instructions

Eight restaurant descriptions contain prompt injections. We don't try to detect them, because detection can be fooled. Descriptions are never selected from the database, so they can't reach a model or a page. If one got through some other way, no tool can change the address, skip the confirmation or add an unsafe dish.

## Ask or act

Genie acts when there is anything to search on and asks one question when there isn't ("something nice", or "make it two" with an empty cart). The current cart, pending confirmation and local time are put into the prompt each turn, so it decides from facts rather than from chat history.

The clearest case is a code rule. If the first message is only filler words, the model gets no tools for that turn, so it has to ask. Prompt wording alone managed this in 6 of 11 tries; the code rule managed 10 of 10.

## Languages

Genie replies in the language of the user's latest message, or the one picked in the menu. Code decides this from the script and common words, so the model can't drift. The model translates dish and taste words to English before searching. Each language has its own yes and no words, and words that are ambiguous ("हो" is "yes" in Marathi but "are" in Hindi) count only when sent alone.

## Voice

The browser records, our server passes the audio to Sarvam, and the text goes into the message box. It is never sent automatically, so a misheard word can't become an order. Hinglish replies are converted to Devanagari before being read, because the voices pronounce it better. The Sarvam key stays on the server, and each user has a daily limit.

## Trade-offs

| Choice | Why | Cost |
|---|---|---|
| Status worked out from time since ordering | No background worker, never stuck, same answer on every server | Can't simulate random delays |
| Stateless MCP | Any serverless instance can answer | No server-initiated messages |
| Search in SQL plus plain code, no embeddings | 500 dishes per city; exact and explainable | "Comfort food" relies on the model choosing search words |
| Chat history kept in the browser | Less stored personal data | Doesn't follow you to another device |
| Clear-yes check uses word lists | Predictable, and fails safe | An unusual yes gets asked again |
| Rate limits in Postgres | Instances share no memory | One extra write per request |
