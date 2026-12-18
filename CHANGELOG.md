# Changelog

## 1.0.0 - 2026-12-18

- Initial React Router 7 framework-mode SSR sample for App Service Builder, served by
  `react-router-serve` on Node.js 24.
- Loaders, a 404 `ErrorBoundary`, a redirect, root middleware, a prerendered route, and
  health, version, and streaming resource routes.
- `<Form>` and `useFetcher` actions protected by React Router's built-in Origin check plus
  an app-implemented `X-Forwarded-Host` check, with a build-time `ALLOWED_ACTION_ORIGINS`
  allow-list for proxied hosting.
- Streaming SSR with `<Suspense>`/`<Await>` and a streaming resource route.
- `scripts/verify.ps1` endpoint checks, `npm test`, and GitHub validation workflow.
