import { requireUser } from "@/lib/auth";
import { trackOrder } from "@/lib/commerce";
import { handle } from "@/lib/http";

export const maxDuration = 60;

export const GET = (req: Request, { params }: { params: Promise<{ id: string }> }) => handle(async () => {
  const user = await requireUser(req);
  const { id } = await params;
  let order = await trackOrder(user, id);
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(c) {
      const send = () => c.enqueue(enc.encode(`data: ${JSON.stringify(order)}\n\n`));
      const stopAt = Date.now() + 50_000;
      try {
        c.enqueue(enc.encode("retry: 1000\n\n"));
        send();
        while (Date.now() < stopAt && !req.signal.aborted && !["DELIVERED", "CANCELLED"].includes(order.status)) {
          await new Promise((r) => setTimeout(r, 2000));
          const next = await trackOrder(user, id);
          const changed = next.status !== order.status;
          order = next;
          if (changed) send();
          else c.enqueue(enc.encode(": still here\n\n"));
        }
        c.close();
      } catch {
        try { c.close(); } catch {}
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" } });
});
