// Stripe's REST API, called with fetch (no SDK). STRIPE_SECRET_KEY lives only in the server's env.

/** Stripe's form encoding: nested objects and arrays as a[b][0][c]=v. */
export function stripeForm(value: unknown, key = "", out = new URLSearchParams()) {
  if (value === undefined) return out;
  if (value !== null && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) stripeForm(v, key ? `${key}[${k}]` : k, out);
  } else out.append(key, String(value));
  return out;
}

/** Opens a Checkout session; returns its URL, or null (the Stripe error is logged, never the customer). */
export async function createCheckout(key: string, params: Record<string, unknown>, tag: string) {
  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: stripeForm(params),
  });
  const session = await res.json();
  if (!res.ok) {
    console.error(`[${tag}] stripe ${res.status}: ${session?.error?.message ?? "unknown error"}`);
    return null;
  }
  return session.url as string;
}

/** Where to send the visitor back to: the request's own origin (behind Caddy) and a path on this site. */
export function returnUrl(request: Request, path: string, fallback: string) {
  const h = request.headers;
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  return `${origin}${path.startsWith("/") && !path.startsWith("//") ? path : fallback}`;
}
