import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

// The admin page's login: one shared password, ADMIN_PASSWORD, set only on the server (never in git).
// A signed cookie keeps you signed in for 7 days; changing the password signs everyone out.

export const COOKIE = "sothis_admin";
export const MAX_AGE = 7 * 24 * 60 * 60;
const PASSWORD = process.env.ADMIN_PASSWORD ?? "";
export const adminConfigured = PASSWORD.length >= 8;

const key = () => createHash("sha256").update(`sothis-admin:${PASSWORD}`).digest();
const sign = (exp: string) => createHmac("sha256", key()).update(exp).digest("hex");
const same = (a: string, b: string) => {
  const x = createHash("sha256").update(a).digest();
  const y = createHash("sha256").update(b).digest();
  return timingSafeEqual(x, y);
};

export const passwordOk = (attempt: string) => adminConfigured && same(attempt, PASSWORD);

export function token() {
  const exp = String(Math.floor(Date.now() / 1000) + MAX_AGE);
  return `${exp}.${sign(exp)}`;
}

function valid(t: string | undefined) {
  if (!adminConfigured || !t) return false;
  const [exp, mac] = t.split(".");
  return Boolean(exp && mac) && Number(exp) > Date.now() / 1000 && same(mac, sign(exp));
}

export async function isAdmin() {
  return valid((await cookies()).get(COOKIE)?.value);
}

export const cookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict" as const, path: "/", maxAge: MAX_AGE };
