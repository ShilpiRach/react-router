import { Suspense } from "react";
import { Await } from "react-router";

import type { Route } from "./+types/streaming";

export function headers(_: Route.HeadersArgs) {
  return { "Cache-Control": "no-store" };
}

export async function loader() {
  const shellRenderedAt = new Date().toISOString();
  // Not awaited: React Router streams the shell first and the resolved value later.
  const deferred = new Promise<{ message: string; resolvedAt: string }>((resolve) =>
    setTimeout(() => resolve({ message: "Deferred section resolved", resolvedAt: new Date().toISOString() }), 2000),
  );
  return { shellRenderedAt, deferred };
}

export default function Streaming({ loaderData }: Route.ComponentProps) {
  return (
    <section>
      <h1>Streaming shell rendered</h1>
      <p>Shell rendered at {loaderData.shellRenderedAt}. The section below resolves about 2 seconds later.</p>
      <Suspense fallback={<p data-testid="deferred-fallback">Loading deferred section...</p>}>
        <Await resolve={loaderData.deferred} errorElement={<p>Deferred section failed.</p>}>
          {(value) => (
            <p data-testid="deferred">
              {value.message} at {value.resolvedAt}
            </p>
          )}
        </Await>
      </Suspense>
    </section>
  );
}
