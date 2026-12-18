import type { Config } from "@react-router/dev/config";

// React Router rejects action POSTs whose Origin doesn't match request.url. Behind
// App Service Builder, react-router-serve builds request.url from the internal Host
// header, so the public origin must be allow-listed at build time. Set the build
// variable ALLOWED_ACTION_ORIGINS to your app's exact public host (comma-separated
// for several, for example "myapp.example.com"). Wildcards are refused on purpose.
const allowedActionOrigins = (process.env.ALLOWED_ACTION_ORIGINS ?? "")
  .split(",")
  .map((value) => value.trim().toLowerCase())
  .filter(Boolean);

for (const host of allowedActionOrigins) {
  if (host.includes("*") || host.includes("/")) {
    throw new Error(`ALLOWED_ACTION_ORIGINS entries must be exact hosts without wildcards or schemes: "${host}"`);
  }
}

export default {
  ssr: true,
  // One route is rendered to HTML at build time; every other route renders per request.
  prerender: ["/prerendered"],
  allowedActionOrigins,
  future: {
    // Stable middleware API (opt-in in v7, default in v8).
    v8_middleware: true,
    // Opt in to the remaining v8 behaviors so the sample upgrades cleanly.
    v8_splitRouteModules: true,
    v8_viteEnvironmentApi: true,
    v8_passThroughRequests: true,
    v8_trailingSlashAwareDataRequests: true,
  },
} satisfies Config;
