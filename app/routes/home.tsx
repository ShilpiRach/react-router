import { Link } from "react-router";

import type { Route } from "./+types/home";
import { products } from "../lib/products";

export function meta(_: Route.MetaArgs) {
  return [{ title: "React Router on App Service Builder" }];
}

const testRoutes: Array<{ href: string; label: string; reload?: boolean }> = [
  { href: "/dynamic", label: "Request-time SSR loader" },
  ...products.map((product) => ({ href: `/products/${product.slug}`, label: `Product: ${product.name}` })),
  { href: "/products/unknown", label: "Unknown product (404 ErrorBoundary)" },
  { href: "/missing-page", label: "Unmatched route (custom 404)" },
  { href: "/legacy", label: "Legacy redirect" },
  { href: "/middleware-check", label: "Middleware response header" },
  { href: "/form", label: "Form action and fetcher (Origin check)" },
  { href: "/streaming", label: "Streaming SSR with Suspense and Await" },
  { href: "/prerendered", label: "Prerendered route" },
  { href: "/api/health", label: "Health resource route", reload: true },
  { href: "/api/version", label: "Version resource route", reload: true },
  { href: "/api/stream", label: "Streaming resource route", reload: true },
  { href: "/logo.svg", label: "Static asset from public/", reload: true },
];

export default function Home() {
  return (
    <section>
      <h1>React Router is running</h1>
      <p>
        A React Router v7 framework-mode app rendered on the server by <code>react-router-serve</code>. Each link
        exercises a server feature that <code>scripts/verify.ps1</code> checks.
      </p>
      <ul className="route-list">
        {testRoutes.map((item) => (
          <li key={item.href}>
            <Link to={item.href} reloadDocument={item.reload}>
              {item.label}
            </Link>{" "}
            <code>{item.href}</code>
          </li>
        ))}
      </ul>
    </section>
  );
}
