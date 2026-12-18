# React Router sample for App Service Builder

A React Router 7 (framework mode, the successor to Remix) server-rendered app used as a
compatibility fixture for [App Service Builder](https://builder.appservice.azure.com/docs/).
It runs on Node.js 24 under the stock `react-router-serve` production server and exercises
loaders, actions, middleware, error boundaries, prerendering, and streaming. Every feature listed
below is checked by `scripts/verify.ps1`.

**This sample has only been verified locally, directly and behind a local simulation of the
Builder proxy path. It has not been verified on a live App Service Builder deployment.** The
"Builder expectation" column is a prediction from that local testing, not a deployment result.

## Versions

| Component | Version |
|---|---|
| `react-router`, `@react-router/node`, `@react-router/serve`, `@react-router/dev` | 7.18.7 (pinned) |
| React / React DOM | 19.3.1 |
| Vite | 8.4.2 |
| Node.js | 24 (`platformVersion: "24"`) |

React Router 8 is available; this sample deliberately stays on the latest 7.x release and
opts in to all `v8_*` future flags so the upgrade is small.

## Feature test matrix

| Feature | Route | How `verify.ps1` checks it | Builder expectation |
|---|---|---|---|
| Home page | `/` | 200 and "React Router is running" | Expected to work |
| Request-time SSR (`loader`) | `/dynamic` | 200, `Cache-Control: no-store`, request ID differs between two requests | Expected to work |
| Dynamic route | `/products/widget-1` | 200 and "Widget 1" | Expected to work |
| Loader `throw data(..., { status: 404 })` + route `ErrorBoundary` | `/products/unknown` | 404 and "Product not found" | Expected to work |
| Unmatched route, root `ErrorBoundary` | `/missing-page` | 404 and "React Router page not found" | Expected to work |
| `redirect()` | `/legacy` | 301 with `Location: /` | Expected to work |
| Middleware (`future.v8_middleware`) | `/middleware-check` | 200 and `x-builder-apps-proxy: active` | Expected to work |
| Static assets from `public/` | `/logo.svg`, `/styles.css` | 200, SVG content type, CSS content | Expected to work |
| Health resource route | `/api/health` | 200 and `{"status":"ok"}` | Expected to work |
| Version resource route | `/api/version` | 200 and `"app":"react-router"` | Expected to work |
| Prerendered route (`prerender` config) | `/prerendered` | 301 to `/prerendered/`, then 200 HTML; `/prerendered.data` 200 | Expected to work |
| `<Form method="post">` action, same origin | `/form` | POST with `Origin: <BaseUrl origin>` returns 200 "Saved: ..." | **Known gap unless `ALLOWED_ACTION_ORIGINS` is set at build time** (see below) |
| `useFetcher` action, same origin | `/form.data` | Single-fetch POST with matching Origin returns 200 "Saved: ..." | **Known gap unless `ALLOWED_ACTION_ORIGINS` is set at build time** |
| Cross-origin action rejected (built in) | `/form`, `/form.data` | POST with `Origin: https://evil.example` returns 400 | Expected to work |
| Missing Origin rejected (app check) | `/form` | POST without Origin returns 403 "Cross-origin request rejected"; nothing stored | Expected to work |
| Streaming SSR (`<Suspense>` + `<Await>`, `renderToPipeableStream`) | `/streaming` | Shell bytes arrive ≥ 1 s before the deferred section completes; repeated with gzip | Untested on Builder |
| Streaming resource route (`ReadableStream`) | `/api/stream` | 5 `text/event-stream` chunks 500 ms apart, first ≥ 1 s before end; repeated with gzip | Untested on Builder |

`npm test` covers the same behaviors against a locally started production server.

## Actions, Origin checks, and the Builder proxy

App Service Builder forwards requests with an internal `Host` header; the public host appears
only in `X-Forwarded-Host` (with `X-Forwarded-Proto: https`). The browser's `Origin` is the
public origin.

**React Router 7.12+ has a built-in CSRF check.** Before any action runs, it compares the
`Origin` header with the origin of `request.url` and returns **400 Bad Request** on mismatch,
logging:

```text
Error: The `request.url` origin does not match `origin` header from a forwarded action request. Aborting the action.
```

`react-router-serve` builds `request.url` from the `Host` header and cannot enable Express
`trust proxy`, so behind Builder every same-origin `<Form>` and `useFetcher` submission is
rejected by default. This was reproduced locally behind the proxy simulator.

The supported fix that keeps the protection enabled is React Router's `allowedActionOrigins`
config, which this sample reads at **build time** from `ALLOWED_ACTION_ORIGINS`:

1. Create the app and note its public hostname.
2. Add a variable `ALLOWED_ACTION_ORIGINS` whose value is that exact host (for example
   `myapp.example.com`; comma-separate several), scoped to **Build** (or **Build and app runtime**).
3. Deploy again so the server build includes the allow-list.

Wildcards and schemes are refused by `react-router.config.ts`; do not allow-list a shared
domain. The check compares hosts only, so `https` versus `http` does not matter.

In addition, the `/form` action performs an **app-implemented** check (`app/lib/origin.ts`):
`Origin` must be present and its host must equal `X-Forwarded-Host` (falling back to `Host`).
This rejects requests with no `Origin` header, which React Router's built-in check allows.
Trusting `X-Forwarded-Host` here is reasonable because Builder replaces client-supplied
forwarding headers and a cross-site HTML form cannot set custom headers.

## Streaming notes

- `app/entry.server.tsx` uses `renderToPipeableStream` and sends the shell on `onShellReady`.
  Requests whose `User-Agent` is detected by `isbot` (including Node's default `node` agent)
  receive the fully rendered document instead; this is React Router's default behavior.
- `react-router-serve` enables `compression`. React and `@react-router/node` call `flush()`
  after each chunk, so gzip responses still stream; `verify.ps1` checks both encodings.
  `/api/stream` sets `Cache-Control: no-cache, no-transform`, which also skips compression.
- Builder closes a response after 100 seconds without bytes, and open streams do not keep a
  scaled-to-zero app awake.
- The `/form` message list is in memory. Set **Maximum replicas = 1** when demonstrating it.

## Run locally

Requires Node.js 24 and npm.

```sh
npm ci --ignore-scripts
npm run build
HOST=0.0.0.0 PORT=8080 npm start
```

In PowerShell:

```powershell
npm ci --ignore-scripts
npm run build
$env:HOST = "0.0.0.0"; $env:PORT = "8080"; npm start
```

`react-router-serve` reads `PORT` (default 3000, or the next free port) and `HOST`. **Without
`HOST` it binds to the first non-internal IPv4 address, not `0.0.0.0`**, so the Builder start
command sets both. Open `http://localhost:8080/`.

`npm run dev` starts the Vite development server for local editing only; Builder must not run it.

## Verify

```sh
npm run typecheck
npm run build
npm test
```

With the production server running, use PowerShell 7:

```powershell
pwsh -NoProfile -File .\scripts\verify.ps1 -BaseUrl http://localhost:8080
```

To reproduce the Builder request path locally, run a reverse proxy that rewrites `Host` to an
internal name and sets `X-Forwarded-Host` / `X-Forwarded-Proto`, rebuild with
`ALLOWED_ACTION_ORIGINS=<proxy host:port>`, and run `verify.ps1` against the proxy URL. Without
the allow-list, the same-origin action checks fail with HTTP 400 as described above.

For a deployed app, use the HTTPS runtime URL shown in Builder Portal as `-BaseUrl` after setting
`ALLOWED_ACTION_ORIGINS` to its host.

## Deploy to App Service Builder

`builder.yaml` at the repository root declares one Node.js 24 web component:

```yaml
components:
  - name: web
    role: web
    platform: nodejs
    platformVersion: "24"
    path: /
    run:
      port: 8080
      start: HOST=0.0.0.0 PORT=8080 npm start
      healthCheckPath: /api/health
```

Builder installs dependencies, runs `npm run build` (`react-router build`), and starts
`react-router-serve ./build/server/index.js`.

**Portal:** fork this repository, then follow the
[Portal quickstart](https://builder.appservice.azure.com/docs/quickstarts/portal/): connect GitHub,
create an app from your fork's `main` branch with the repository root as the source directory,
and start a deployment. Then add `ALLOWED_ACTION_ORIGINS` as described above and deploy again.

**CLI:** use `builder app create` as described in the
[Builder CLI quickstart](https://builder.appservice.azure.com/docs/quickstarts/builder-cli/).

## Project layout

| Path | Purpose |
|---|---|
| `app/root.tsx` | Document layout, root middleware, and root `ErrorBoundary` |
| `app/routes.ts` | Route configuration |
| `app/routes/` | Route modules and resource routes |
| `app/lib/origin.ts` | App-implemented Origin / `X-Forwarded-Host` check |
| `app/entry.server.tsx` | Streaming server renderer |
| `react-router.config.ts` | SSR, prerender, `allowedActionOrigins`, and future flags |
| `public/` | Static assets |
| `scripts/verify.ps1` | Endpoint and streaming verification |
| `test/app.test.mjs` | `node --test` suite |

## Resources

- [App Service Builder documentation](https://builder.appservice.azure.com/docs/)
- [React Router documentation](https://reactrouter.com/)
- [Contributing](CONTRIBUTING.md)
- [Code of Conduct](.github/CODE_OF_CONDUCT.md)
- [Security reporting](SECURITY.md)
- [Changelog](CHANGELOG.md)
- [MIT license](LICENSE.md)
