import { isAdmin } from "@/lib/admin";
import { markRead } from "@/lib/inbox";

// Marks a message read (sent by the admin page when a message is opened) or unread (the "Mark as unread"
// button, which then returns to the page it came from). Admins only; the cookie is SameSite=Strict.
export async function POST(request: Request) {
  if (!(await isAdmin())) return new Response("Not found", { status: 404 });
  const form = await request.formData().catch(() => null);
  const id = Number(form?.get("id"));
  if (!Number.isInteger(id) || id < 1) return new Response("Bad request", { status: 400 });
  const unread = form?.get("unread") === "1";
  markRead(id, !unread);
  const back = String(form?.get("back") ?? "");
  return back.startsWith("/admin/") && !back.startsWith("/admin//")
    ? new Response(null, { status: 303, headers: { Location: back } })
    : new Response(null, { status: 204 });
}
