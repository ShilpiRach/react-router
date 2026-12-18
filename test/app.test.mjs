import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import net from "node:net";
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";

import { isSameOriginRequest } from "../app/lib/origin.ts";

const serverBuild = "./build/server/index.js";
const browserUserAgent =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0";
let server;
let base;

async function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.unref();
    probe.on("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

async function waitForServer(url, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Server did not become ready at ${url}`);
}

function post(path, fields, headers = {}) {
  return fetch(`${base}${path}`, {
    method: "POST",
    redirect: "manual",
    headers: { "content-type": "application/x-www-form-urlencoded", ...headers },
    body: new URLSearchParams(fields),
  });
}

async function timeStream(path, firstMarker) {
  const started = performance.now();
  // isbot() treats non-browser agents such as "node" as crawlers, which get the fully rendered document.
  const response = await fetch(`${base}${path}`, { headers: { "user-agent": browserUserAgent } });
  assert.equal(response.status, 200);
  const decoder = new TextDecoder();
  let text = "";
  let firstAt;
  for await (const chunk of response.body) {
    text += decoder.decode(chunk, { stream: true });
    if (firstAt === undefined && text.includes(firstMarker)) firstAt = performance.now() - started;
  }
  return { text, firstAt, endAt: performance.now() - started };
}

describe("origin check helper", () => {
  const request = (headers) => new Request("http://internal/form", { method: "POST", headers });

  test("accepts Origin matching X-Forwarded-Host", () => {
    assert.equal(
      isSameOriginRequest(request({ origin: "https://app.example.com", host: "internal:8080", "x-forwarded-host": "app.example.com" })),
      true,
    );
  });

  test("falls back to Host without X-Forwarded-Host", () => {
    assert.equal(isSameOriginRequest(request({ origin: "http://localhost:8080", host: "localhost:8080" })), true);
  });

  test("rejects a mismatched, missing, or opaque Origin", () => {
    assert.equal(isSameOriginRequest(request({ origin: "https://evil.example", "x-forwarded-host": "app.example.com" })), false);
    assert.equal(isSameOriginRequest(request({ host: "localhost:8080" })), false);
    assert.equal(isSameOriginRequest(request({ origin: "null", host: "localhost:8080" })), false);
  });
});

describe("react-router-serve production build", () => {
  before(async () => {
    assert.ok(existsSync(serverBuild), "Run `npm run build` before `npm test`.");
    const port = await freePort();
    base = `http://127.0.0.1:${port}`;
    server = spawn(process.execPath, ["node_modules/@react-router/serve/bin.js", serverBuild], {
      env: { ...process.env, HOST: "127.0.0.1", PORT: String(port), NODE_ENV: "production" },
      stdio: "ignore",
    });
    await waitForServer(`${base}/api/health`);
  });

  after(() => {
    server?.kill();
  });

  test("health and version resource routes", async () => {
    const health = await fetch(`${base}/api/health`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { status: "ok" });

    const version = await (await fetch(`${base}/api/version`)).json();
    assert.equal(version.app, "react-router");
    assert.match(version.frameworkVersion, /^7\./);
  });

  test("home, middleware header, 404s, and redirect", async () => {
    assert.match(await (await fetch(`${base}/`)).text(), /React Router is running/);

    const middleware = await fetch(`${base}/middleware-check`);
    assert.equal(middleware.headers.get("x-builder-apps-proxy"), "active");

    const product = await fetch(`${base}/products/unknown`);
    assert.equal(product.status, 404);
    assert.match(await product.text(), /Product not found/);

    const missing = await fetch(`${base}/missing-page`);
    assert.equal(missing.status, 404);
    assert.match(await missing.text(), /React Router page not found/);

    const legacy = await fetch(`${base}/legacy`, { redirect: "manual" });
    assert.equal(legacy.status, 301);
    assert.equal(legacy.headers.get("location"), "/");
  });

  test("form action accepts same-origin and rejects cross-origin posts", async () => {
    const ok = await post("/form", { message: "from-test" }, { origin: base });
    assert.equal(ok.status, 200);
    assert.match(await ok.text(), /Saved: from-test/);

    const fetcher = await post("/form.data", { message: "from-fetcher", via: "fetcher" }, { origin: base });
    assert.equal(fetcher.status, 200);
    assert.match(await fetcher.text(), /Saved: from-fetcher/);

    assert.equal((await post("/form", { message: "evil" }, { origin: "https://evil.example" })).status, 400);
    assert.equal((await post("/form", { message: "no-origin" })).status, 403);
  });

  test(
    "built-in check rejects a proxied public Origin unless ALLOWED_ACTION_ORIGINS was set at build time",
    { skip: Boolean(process.env.ALLOWED_ACTION_ORIGINS) },
    async () => {
      const response = await post(
        "/form",
        { message: "proxied" },
        { origin: "https://app.example.com", "x-forwarded-host": "app.example.com", "x-forwarded-proto": "https" },
      );
      assert.equal(response.status, 400);
    },
  );

  test("streaming SSR flushes the shell before deferred data resolves", async () => {
    const { text, firstAt, endAt } = await timeStream("/streaming", "Streaming shell rendered");
    assert.ok(firstAt !== undefined, "shell marker missing");
    assert.match(text, /Deferred section resolved/);
    assert.ok(endAt - firstAt >= 1000, `buffered: first ${firstAt}ms, end ${endAt}ms`);
  });

  test("streaming resource route emits chunks over time", async () => {
    const { text, firstAt, endAt } = await timeStream("/api/stream", "data: chunk 1");
    assert.equal(text.match(/data: chunk \d/g)?.length, 5);
    assert.ok(endAt - firstAt >= 1000, `buffered: first ${firstAt}ms, end ${endAt}ms`);
  });
});
