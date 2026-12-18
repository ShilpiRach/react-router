import { data, Form, useFetcher, useNavigation } from "react-router";

import type { Route } from "./+types/form";
import { expectedHost, isSameOriginRequest } from "../lib/origin";

// In-memory state: set Maximum replicas = 1 on App Service Builder when demonstrating it.
const messages: Array<{ text: string; via: string; at: string }> = [];

export function headers(_: Route.HeadersArgs) {
  return { "Cache-Control": "no-store" };
}

export async function loader() {
  return { messages: messages.slice(-10).reverse() };
}

export async function action({ request }: Route.ActionArgs) {
  if (!isSameOriginRequest(request)) {
    return data(
      {
        ok: false as const,
        error: "Cross-origin request rejected",
        detail: `Origin ${request.headers.get("origin") ?? "(missing)"} does not match ${expectedHost(request) ?? "(no host)"}.`,
      },
      { status: 403 },
    );
  }

  const formData = await request.formData();
  const text = String(formData.get("message") ?? "").trim().slice(0, 200);
  const via = formData.get("via") === "fetcher" ? "fetcher" : "form";
  if (!text) {
    return data({ ok: false as const, error: "Message is required", detail: "" }, { status: 400 });
  }

  messages.push({ text, via, at: new Date().toISOString() });
  if (messages.length > 100) messages.shift();
  return { ok: true as const, saved: `Saved: ${text}`, via };
}

type ActionResult =
  | { ok: true; saved: string; via: string }
  | { ok: false; error: string; detail: string };

function Result({ value }: { value: ActionResult | undefined }) {
  if (!value) return null;
  return value.ok ? (
    <p role="status" className="ok">
      {value.saved} (via {value.via})
    </p>
  ) : (
    <p role="alert" className="error">
      {value.error}. {value.detail}
    </p>
  );
}

export default function FormPage({ loaderData, actionData }: Route.ComponentProps) {
  const navigation = useNavigation();
  const fetcher = useFetcher<typeof action>();

  return (
    <section>
      <h1>Form action</h1>
      <p>
        Both forms post to this route&apos;s <code>action</code>. The action applies an app-implemented Origin check
        against <code>X-Forwarded-Host</code> (falling back to <code>Host</code>); React Router has no built-in CSRF
        protection.
      </p>

      <h2>&lt;Form method=&quot;post&quot;&gt;</h2>
      <Form method="post">
        <input type="hidden" name="via" value="form" />
        <label>
          Message <input name="message" required maxLength={200} />
        </label>{" "}
        <button type="submit" disabled={navigation.state === "submitting"}>
          Submit
        </button>
      </Form>
      <Result value={actionData} />

      <h2>useFetcher</h2>
      <fetcher.Form method="post">
        <input type="hidden" name="via" value="fetcher" />
        <label>
          Message <input name="message" required maxLength={200} />
        </label>{" "}
        <button type="submit" disabled={fetcher.state !== "idle"}>
          Submit with fetcher
        </button>
      </fetcher.Form>
      <Result value={fetcher.data} />

      <h2>Recent messages</h2>
      <ul data-testid="messages">
        {loaderData.messages.map((message) => (
          <li key={`${message.at}-${message.text}`}>
            {message.text} <small>({message.via}, {message.at})</small>
          </li>
        ))}
      </ul>
    </section>
  );
}
