import { COOKIE, cookieOptions, passwordOk, token } from "@/lib/admin";
import { limited } from "@/lib/rateLimit";

// Admin sign-in (a plain form POST from /admin/). 5 tries per 15 minutes per address.
const to = (location: string) => new Response(null, { status: 303, headers: { Location: location } });

export async function POST(request: Request) {
  if (limited(request, 5, 15 * 60_000, "admin-login")) return to("/admin/?error=wait");
  const form = await request.formData().catch(() => null);
  if (!passwordOk(String(form?.get("password") ?? ""))) return to("/admin/?error=1");
  const res = to("/admin/");
  const o = cookieOptions;
  res.headers.append("Set-Cookie", `${COOKIE}=${token()}; Path=${o.path}; Max-Age=${o.maxAge}; HttpOnly; SameSite=Strict${o.secure ? "; Secure" : ""}`);
  return res;
}
