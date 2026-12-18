import type { Route } from "./+types/prerendered";

export async function loader() {
  return { builtAt: new Date().toISOString() };
}

export default function Prerendered({ loaderData }: Route.ComponentProps) {
  return (
    <section>
      <h1>Prerendered at build time</h1>
      <p>
        This route is listed in <code>prerender</code> in <code>react-router.config.ts</code>. Its HTML was generated
        at <span data-testid="built-at">{loaderData.builtAt}</span> and is served as a static file.
      </p>
    </section>
  );
}
