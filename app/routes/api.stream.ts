import type { Route } from "./+types/api.stream";

const encoder = new TextEncoder();

export function loader({ request }: Route.LoaderArgs) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let index = 0;
      const send = () => {
        index += 1;
        controller.enqueue(encoder.encode(`data: chunk ${index} at ${new Date().toISOString()}\n\n`));
        if (index === 5) {
          controller.enqueue(encoder.encode("data: done\n\n"));
          controller.close();
          return;
        }
        timer = setTimeout(send, 500);
      };
      send();
      request.signal.addEventListener("abort", () => clearTimeout(timer));
    },
    cancel() {
      clearTimeout(timer);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
