import { currentUser } from "@/server/auth";
import { subscribe } from "@/server/live";

export const dynamic = "force-dynamic";

/** Server-sent events: one line per thing that happens to this user's sites. */
export async function GET(request: Request) {
  const user = await currentUser();
  if (!user) return new Response("Log in first", { status: 401 });
  const text = new TextEncoder();
  let stop = () => {};
  const stream = new ReadableStream<Uint8Array>({
    async start(out) {
      const send = (s: string) => {
        try {
          out.enqueue(text.encode(s));
        } catch {
          stop();
        }
      };
      const leave = await subscribe(user.id, (e) => send(`data: ${JSON.stringify(e)}\n\n`));
      // Proxies close quiet connections, so say something now and then.
      const pulse = setInterval(() => send(": still here\n\n"), 25_000);
      stop = () => {
        clearInterval(pulse);
        leave();
      };
      request.signal.addEventListener("abort", () => stop());
      if (request.signal.aborted) stop();
      send("retry: 3000\n\n");
    },
    cancel: () => stop(),
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream", "cache-control": "no-cache, no-transform", "x-accel-buffering": "no" } });
}
