// A simple per-address limit for the form endpoints (one server process, so memory is enough):
// stops a script from flooding the shop inbox. Cloudflare passes the visitor's address.
const hits = new Map<string, number[]>();

/** `bucket` keeps separate counts per use (the admin sign-in doesn't share the forms' allowance). */
export function limited(request: Request, max = 6, windowMs = 10 * 60_000, bucket = "forms") {
  const h = request.headers;
  const ip = bucket + ":" + (h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown");
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 10_000) for (const [k, v] of hits) if (now - v[v.length - 1] > windowMs) hits.delete(k);
  return recent.length > max;
}
