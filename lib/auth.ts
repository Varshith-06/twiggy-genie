import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import { db } from "./db";
import { AppError } from "./errors";
import { locate, parseAllergens, parseBudget, parseCity, parseDiet, USER_COLS, type User } from "./profile";

export const SESSION_COOKIE = "twiggy_session";
const DAY = 86_400_000;
export const SESSION_DAYS = 30;
const MCP_TOKEN_DAYS = 60;

const hash = (t: string) => createHash("sha256").update(t).digest("hex");

export async function issueToken(userId: string, kind: "session" | "mcp") {
  const token = `${kind === "mcp" ? "twg_" : "ses_"}${randomBytes(32).toString("base64url")}`;
  const expires = new Date(Date.now() + (kind === "mcp" ? MCP_TOKEN_DAYS : SESSION_DAYS) * DAY);
  await db()`insert into tokens ${db()({ token_hash: hash(token), user_id: userId, kind, expires_at: expires })}`;
  return { token, expires };
}

export async function userForToken(token: string | undefined | null): Promise<User | null> {
  if (!token) return null;
  const sql = db();
  const [u] = await sql<User[]>`
    select ${sql(USER_COLS.map((c) => `u.${c}`))} from tokens t join users u on u.id = t.user_id
    where t.token_hash = ${hash(token)} and t.expires_at > now()`;
  return u ?? null;
}

export const revokeToken = (token: string) => db()`delete from tokens where token_hash = ${hash(token)}`;

export async function rotateMcpToken(userId: string) {
  await db()`delete from tokens where user_id = ${userId} and kind = 'mcp'`;
  return issueToken(userId, "mcp");
}

const bearer = (req: Request) => /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") ?? "")?.[1];

function cookieToken(req: Request) {
  const c = (req.headers.get("cookie") ?? "").split(/;\s*/).find((p) => p.startsWith(`${SESSION_COOKIE}=`));
  return c?.slice(SESSION_COOKIE.length + 1);
}
export const requestToken = (req: Request) => bearer(req) ?? cookieToken(req);
export const userForBearer = (req: Request) => userForToken(bearer(req));

export async function requireUser(req: Request): Promise<User> {
  const u = await userForToken(requestToken(req));
  if (!u) throw new AppError("UNAUTHENTICATED", "Please log in", 401);
  return u;
}

type ProfileInput = Record<string, unknown>;

function profileFields(p: ProfileInput) {
  const city = parseCity(p.city);
  const area = locate(city, p.area);
  const line = String(p.address ?? "").trim().slice(0, 200);
  return {
    diet: parseDiet(p.diet),
    allergens: parseAllergens(p.allergens),
    city,
    address: [line, area.name, city].filter(Boolean).join(", "),
    lat: area.lat,
    lng: area.lng,
    budget: parseBudget(p.budget),
  };
}

export async function signUp(p: ProfileInput): Promise<string> {
  const email = String(p.email ?? "").trim().toLowerCase();
  const password = String(p.password ?? "");
  const name = String(p.name ?? "").trim().slice(0, 60);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200)
    throw new AppError("INVALID_EMAIL", "Enter a valid email");
  if (password.length < 8 || Buffer.byteLength(password) > 72)
    throw new AppError("INVALID_PASSWORD", "Use a password between 8 and 72 characters");
  if (!name) throw new AppError("INVALID_NAME", "Tell us your name");
  if (!String(p.address ?? "").trim()) throw new AppError("INVALID_ADDRESS", "Add your delivery address");
  const row = { email, name, password_hash: await bcrypt.hash(password, 10), ...profileFields(p) };
  const [u] = await db()`insert into users ${db()(row)} on conflict (email) do nothing returning id`;
  if (!u) throw new AppError("EMAIL_TAKEN", "That email already has an account", 409);
  return u.id;
}

// Compared against when the email is unknown, so timing doesn't reveal who has an account.
const DUMMY_HASH = bcrypt.hashSync(randomBytes(16).toString("hex"), 10);

export async function logIn(emailIn: unknown, password: unknown): Promise<string> {
  const email = String(emailIn ?? "").trim().toLowerCase();
  const [u] = await db()`select id, password_hash from users where email = ${email}`;
  const ok = await bcrypt.compare(String(password ?? ""), u?.password_hash ?? DUMMY_HASH);
  if (!u || !ok) throw new AppError("BAD_LOGIN", "Wrong email or password", 401);
  return u.id;
}

export async function updateProfile(userId: string, p: ProfileInput) {
  await db()`update users set ${db()(profileFields(p))} where id = ${userId}`;
}

export async function createEvalUser(p: ProfileInput): Promise<string> {
  const row = { name: "Eval user", ...profileFields({ address: "Test address", ...p }) };
  const [u] = await db()`insert into users ${db()(row)} returning id`;
  return (await issueToken(u.id, "mcp")).token;
}

export async function createGuest(): Promise<string> {
  const row = { name: "Guest", ...profileFields({ address: "12 Demo Street", city: "Bengaluru", diet: "veg", allergens: ["peanut"], budget: 500 }) };
  const [u] = await db()`insert into users ${db()(row)} returning id`;
  return u.id;
}

export async function rateLimit(key: string, max: number, seconds: number) {
  const [r] = await db()`
    insert into rate_limits (key, window_start, count) values (${key}, now(), 1)
    on conflict (key) do update set
      count = case when rate_limits.window_start < now() - make_interval(secs => ${seconds}) then 1 else rate_limits.count + 1 end,
      window_start = case when rate_limits.window_start < now() - make_interval(secs => ${seconds}) then now() else rate_limits.window_start end
    returning count`;
  if (r.count > max) throw new AppError("RATE_LIMITED", "Too many requests. Try again in a little while.", 429);
}
