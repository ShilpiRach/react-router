import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("dynamic", "routes/dynamic.tsx"),
  route("products/:slug", "routes/product.tsx"),
  route("legacy", "routes/legacy.ts"),
  route("middleware-check", "routes/middleware-check.tsx"),
  route("form", "routes/form.tsx"),
  route("streaming", "routes/streaming.tsx"),
  route("prerendered", "routes/prerendered.tsx"),
  route("api/health", "routes/api.health.ts"),
  route("api/version", "routes/api.version.ts"),
  route("api/stream", "routes/api.stream.ts"),
] satisfies RouteConfig;
