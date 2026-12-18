import type { Route } from "./+types/dynamic";

export function headers(_: Route.HeadersArgs) {
  return { "Cache-Control": "no-store" };
}

export async function loader({ request }: Route.LoaderArgs) {
  return {
    renderedAt: new Date().toISOString(),
    requestId: crypto.randomUUID(),
    host: request.headers.get("host"),
    forwardedHost: request.headers.get("x-forwarded-host"),
    forwardedProto: request.headers.get("x-forwarded-proto"),
  };
}

export default function Dynamic({ loaderData }: Route.ComponentProps) {
  return (
    <section>
      <h1>Dynamic server-rendered page</h1>
      <p>This page is rendered by a route loader on every request.</p>
      <dl>
        <dt>Rendered at</dt>
        <dd data-testid="rendered-at">{loaderData.renderedAt}</dd>
        <dt>Request ID</dt>
        <dd data-testid="request-id">{loaderData.requestId}</dd>
        <dt>Host</dt>
        <dd>{loaderData.host ?? "(none)"}</dd>
        <dt>X-Forwarded-Host</dt>
        <dd>{loaderData.forwardedHost ?? "(none)"}</dd>
        <dt>X-Forwarded-Proto</dt>
        <dd>{loaderData.forwardedProto ?? "(none)"}</dd>
      </dl>
    </section>
  );
}
