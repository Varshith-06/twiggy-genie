import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { userForBearer } from "@/lib/auth";
import { createMcpServer } from "@/lib/mcp";

export const maxDuration = 60;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID",
  "Access-Control-Expose-Headers": "Mcp-Session-Id, WWW-Authenticate",
};
const rpcError = (status: number, message: string, headers = {}) =>
  Response.json({ jsonrpc: "2.0", error: { code: -32001, message }, id: null }, { status, headers: { ...CORS, ...headers } });

export async function POST(req: Request) {
  const user = await userForBearer(req);
  if (!user) return rpcError(401, "Send a valid Twiggy token as: Authorization: Bearer <token>", { "WWW-Authenticate": 'Bearer realm="twiggy"' });
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  const server = createMcpServer(user);
  await server.connect(transport);
  const res = await transport.handleRequest(req);
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(CORS)) headers.set(k, v);
  return new Response(res.body, { status: res.status, headers });
}

const notAllowed = () => rpcError(405, "This server is stateless: use POST.", { Allow: "POST, OPTIONS" });
export { notAllowed as GET, notAllowed as DELETE };
export const OPTIONS = () => new Response(null, { status: 204, headers: CORS });
