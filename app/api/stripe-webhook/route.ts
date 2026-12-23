import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { markPaid, message } from "@/lib/inbox";
import { sendForm, sendSaved } from "@/lib/mail";

// Stripe tells us when an order is paid; the shop gets a "New order" email at info@ (as the old site's
// WooCommerce did). A paid valuation fee (metadata.kind "valuation") sends the saved valuation request,
// with its photos, instead. Called by Stripe, not the browser, so it arrives even if the customer closes the tab.
// Needs STRIPE_WEBHOOK_SECRET (the endpoint's signing secret) next to STRIPE_SECRET_KEY on the server.

const TOLERANCE_S = 300;

/** Stripe-Signature: t=<time>,v1=<hmac>; the HMAC-SHA256 of "<t>.<raw body>" with the endpoint secret. */
function verified(body: string, header: string | null, secret: string) {
  if (!header) return false;
  const pairs = header.split(",").map((p) => [p.slice(0, p.indexOf("=")), p.slice(p.indexOf("=") + 1)]);
  const t = pairs.find(([k]) => k === "t")?.[1];
  if (!t || Math.abs(Date.now() / 1000 - Number(t)) > TOLERANCE_S) return false;
  const expected = createHmac("sha256", secret).update(`${t}.${body}`).digest();
  return pairs.filter(([k]) => k === "v1").some(([, v]) => {
    const got = Buffer.from(v, "hex");
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
}

const money = (cents: number, currency: string) => new Intl.NumberFormat("en-IE", { style: "currency", currency: currency.toUpperCase() }).format(cents / 100);

type Session = {
  id: string;
  payment_status: string;
  amount_total: number;
  currency: string;
  customer_email?: string;
  customer_details?: { email?: string; name?: string; phone?: string };
  locale?: string;
  metadata?: Record<string, string>;
  payment_intent?: string;
};

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const key = process.env.STRIPE_SECRET_KEY;
  if (!secret || !key) return NextResponse.json({ error: "Not configured." }, { status: 503 });
  const body = await request.text();
  if (!verified(body, request.headers.get("stripe-signature"), secret)) return NextResponse.json({ error: "Bad signature." }, { status: 400 });

  const event = JSON.parse(body) as { id: string; type: string; livemode: boolean; data: { object: Session } };
  // Card payments complete at once; slower methods (bank transfer, some wallets) confirm later.
  const paidNow = event.type === "checkout.session.completed" && event.data.object.payment_status === "paid";
  if (!paidNow && event.type !== "checkout.session.async_payment_succeeded") return NextResponse.json({ received: true });

  const s = event.data.object;
  if (s.metadata?.kind === "valuation") return valuationPaid(s, event.livemode);
  const res = await fetch(`https://api.stripe.com/v1/checkout/sessions/${s.id}/line_items?limit=100`, { headers: { Authorization: `Bearer ${key}` } });
  const lines = res.ok ? ((await res.json()).data as { description: string; amount_total: number; currency: string }[]) : [];
  const m = s.metadata ?? {};

  const delivered = await sendForm({
    kind: "order",
    ref: s.id,
    subject: `New order: ${money(s.amount_total, s.currency)}${m.skus ? ` (${m.skus})` : ""}${event.livemode ? "" : " [Stripe test mode]"}`,
    replyTo: s.customer_details?.email ?? s.customer_email ?? "",
    fields: {
      total: money(s.amount_total, s.currency),
      items: lines.map((l) => `${l.description}: ${money(l.amount_total, l.currency)}`).join("\n") || m.skus || "",
      references: m.skus ?? "",
      customer: s.customer_details?.name ?? "",
      email: s.customer_details?.email ?? s.customer_email ?? "",
      phone: m.phone || s.customer_details?.phone || "",
      shipping: m.shipping ?? "",
      billing: m.billing ?? "",
      language: s.locale ?? "",
      "stripe payment": s.payment_intent ? `https://dashboard.stripe.com/${event.livemode ? "" : "test/"}payments/${s.payment_intent}` : s.id,
    },
    photos: [],
  });
  // Not sent: a 500 makes Stripe retry later (it retries for up to three days).
  console.info(`[order] ${s.id} emailed=${delivered}`);
  return delivered ? NextResponse.json({ received: true }) : NextResponse.json({ error: "Email failed." }, { status: 500 });
}

/** The valuation fee is paid: mark the saved request paid and email it to the shop (once; a retried event
 *  after a successful email changes nothing). */
async function valuationPaid(s: Session, livemode: boolean) {
  const id = Number(s.metadata?.message);
  const saved = message(id);
  if (!saved) {
    console.error(`[valuation] paid session ${s.id} has no saved request ${id}`);
    return NextResponse.json({ received: true });
  }
  if (saved.payment === "paid" && saved.delivered) return NextResponse.json({ received: true });
  const link = s.payment_intent ? `https://dashboard.stripe.com/${livemode ? "" : "test/"}payments/${s.payment_intent}` : s.id;
  const m = markPaid(id, `Paid ${money(s.amount_total, s.currency)} online (${link})`)!;
  const delivered = await sendSaved(m, `${m.subject} [fee paid]${livemode ? "" : " [Stripe test mode]"}`);
  console.info(`[valuation] ${saved.fields.reference ?? id} paid, emailed=${delivered}`);
  return delivered ? NextResponse.json({ received: true }) : NextResponse.json({ error: "Email failed." }, { status: 500 });
}
