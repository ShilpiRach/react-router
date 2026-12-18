/**
 * Same-origin check for actions. React Router has no built-in CSRF or Origin validation,
 * so this sample implements one explicitly.
 *
 * Behind App Service Builder the app receives an internal Host header; the public host
 * the browser used is only in X-Forwarded-Host. Builder strips client-supplied forwarding
 * headers, and a cross-site HTML form cannot set custom headers, so the forwarded host is
 * a safe value to compare with the browser's Origin. Only the host (name and port) is
 * compared: the scheme is not, because X-Forwarded-Proto describes the edge, and a local
 * proxy (or an http development URL) can legitimately differ from it.
 */
export function expectedHost(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-host");
  const host = forwarded ? forwarded.split(",")[0] : request.headers.get("host");
  return host ? host.trim().toLowerCase() : null;
}

export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin || origin === "null") return false;

  let originHost: string;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }

  return originHost === expectedHost(request);
}
