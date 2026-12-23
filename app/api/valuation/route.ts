import { NextResponse } from "next/server";
import { hasLocale } from "@/lib/i18n";
import { record } from "@/lib/inbox";
import { sendForm } from "@/lib/mail";
import { site } from "@/lib/site";
import { createCheckout, returnUrl } from "@/lib/stripe";
import { checkPhotos } from "@/lib/photos";
import { limited } from "@/lib/rateLimit";

// Valuation requests from the sell pages and the calculator, validated server-side. A valuation costs
// site.valuationFeeUsd (US$100): the request is saved (admin page, "awaiting payment") and the visitor is
// sent to Stripe Checkout; the shop is emailed with the photos only once Stripe confirms the payment
// (app/api/stripe-webhook). Without STRIPE_SECRET_KEY it is emailed straight away, as before.

const TYPES = new Set(["diamond", "coloured", "watch", "antique", "other"]);
const TEXT_FIELDS = ["carat", "shape", "colour", "stoneColour", "clarity", "report", "stone", "origin", "brand", "model", "reference", "year", "boxPapers", "piece", "era", "mainStones", "hallmarks", "metal", "cut", "condition", "notes", "name", "email", "phone", "country", "contactBy", "lang", "calculator"];

export async function POST(request: Request) {
  if (limited(request)) return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Expected a form submission." }, { status: 400 });
  }

  const str = (k: string, max = 200) => String(form.get(k) ?? "").trim().slice(0, max);
  const type = str("type");
  const errors: string[] = [];
  if (!TYPES.has(type)) errors.push("type");
  if (!str("name")) errors.push("name");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str("email"))) errors.push("email");
  if (!str("phone")) errors.push("phone");
  if (str("stoneColour") && !/^#[0-9a-f]{6}$/i.test(str("stoneColour"))) errors.push("stoneColour");

  const { photos, errors: photoErrors } = checkPhotos(form);
  errors.push(...photoErrors);
  if (errors.length) return NextResponse.json({ error: "Invalid request.", fields: errors }, { status: 422 });

  const request_ = Object.fromEntries(TEXT_FIELDS.map((k) => [k, str(k, k === "notes" ? 2000 : 200)]).filter(([, v]) => v));
  const ref = `SD-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  const message = {
    kind: "valuation" as const,
    subject: `Valuation request ${ref}: ${type}${request_.carat ? ` ${request_.carat} ct` : ""} from ${request_.name}`,
    replyTo: request_.email,
    fields: { reference: ref, type, ...request_ },
    photos,
  };

  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    const delivered = await sendForm(message);
    console.info(`[valuation] ${ref} type=${type} delivered=${delivered} photos=${photos.length} (no payment configured)`);
    return NextResponse.json({ ref, delivered });
  }

  const id = await record({ ...message, fields: { ...message.fields, payment: `awaiting US$${site.valuationFeeUsd}` }, payment: "pending" });
  if (id == null) return NextResponse.json({ error: "Could not save the request." }, { status: 500 });

  // Back to the page the form is on; Stripe's page in the visitor's language.
  const back = str("returnPath", 300).split("?")[0];
  const lang = hasLocale(request_.lang ?? "") ? request_.lang! : "en";
  const meta = { kind: "valuation", message: String(id), reference: ref };
  const url = await createCheckout(
    key,
    {
      mode: "payment",
      locale: lang,
      customer_email: request_.email,
      line_items: [
        {
          quantity: 1,
          price_data: { currency: "usd", unit_amount: site.valuationFeeUsd * 100, product_data: { name: "Expert valuation", description: `Valuation request ${ref}` } },
        },
      ],
      metadata: meta,
      payment_intent_data: { metadata: meta, description: `Sothis Diamonds valuation ${ref}` },
      success_url: `${returnUrl(request, back, "/sell-diamond/")}?valuation=paid&ref=${ref}`,
      cancel_url: `${returnUrl(request, back, "/sell-diamond/")}?valuation=cancelled`,
    },
    "valuation",
  );
  console.info(`[valuation] ${ref} type=${type} saved=${id} checkout=${Boolean(url)} photos=${photos.length}`);
  if (!url) return NextResponse.json({ error: "Payment could not be started." }, { status: 502 });
  return NextResponse.json({ ref, url });
}
