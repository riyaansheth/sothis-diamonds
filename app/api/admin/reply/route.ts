import { isAdmin } from "@/lib/admin";
import { addReply, markRead, markReplyDelivered, message } from "@/lib/inbox";
import { sendReply } from "@/lib/mail";

// Sends a reply typed on the admin page to the customer who wrote the message, saves it under that
// message, and returns to the page with ?replied=<id> (or ?replyfailed=<id> if the email didn't go).
export async function POST(request: Request) {
  if (!(await isAdmin())) return new Response("Not found", { status: 404 });
  const form = await request.formData().catch(() => null);
  const m = message(Number(form?.get("id")));
  const subject = String(form?.get("subject") ?? "").trim().slice(0, 300);
  const body = String(form?.get("body") ?? "").slice(0, 20_000);
  const to = m?.reply_to ?? "";
  if (!m || !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(to) || !subject || !body.trim()) return new Response("Bad request", { status: 400 });

  const replyId = addReply({ messageId: m.id, to, subject, body });
  const sent = await sendReply({ to, subject, body });
  markReplyDelivered(replyId, sent);
  markRead(m.id, true);

  const back = String(form?.get("back") ?? "/admin/");
  const url = new URL(back.startsWith("/admin/") && !back.startsWith("/admin//") ? back : "/admin/", "http://x");
  url.searchParams.delete("replied");
  url.searchParams.delete("replyfailed");
  url.searchParams.set(sent ? "replied" : "replyfailed", String(m.id));
  return new Response(null, { status: 303, headers: { Location: `${url.pathname}${url.search}#m${m.id}` } });
}
