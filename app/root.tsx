import {
  isRouteErrorResponse,
  Link,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from "react-router";

import type { Route } from "./+types/root";

export const links: Route.LinksFunction = () => [{ rel: "stylesheet", href: "/styles.css" }];

// Server middleware runs for every document, data (.data), and resource route request.
export const middleware: Route.MiddlewareFunction[] = [
  async (_args, next) => {
    const response = await next();
    response.headers.set("x-builder-apps-proxy", "active");
    return response;
  },
];

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body>
        <header className="site-header">
          <Link to="/">
            <img src="/logo.svg" alt="" width="28" height="28" /> React Router on App Service Builder
          </Link>
        </header>
        <main>{children}</main>
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  if (isRouteErrorResponse(error) && error.status === 404) {
    return (
      <section>
        <h1>React Router page not found</h1>
        <p>The requested page does not exist. Return to the <Link to="/">home page</Link>.</p>
      </section>
    );
  }

  const message = isRouteErrorResponse(error) ? `${error.status} ${error.statusText}` : "Unexpected error";
  const stack = import.meta.env.DEV && error instanceof Error ? error.stack : undefined;
  return (
    <section>
      <h1>React Router error</h1>
      <p>{message}</p>
      {stack && <pre>{stack}</pre>}
    </section>
  );
}
