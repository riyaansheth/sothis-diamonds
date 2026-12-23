import { COOKIE } from "@/lib/admin";

export async function POST() {
  return new Response(null, { status: 303, headers: { Location: "/admin/", "Set-Cookie": `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict` } });
}
