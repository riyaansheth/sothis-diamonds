import { NextResponse } from "next/server";
import { sendForm } from "@/lib/mail";
import { checkPhotos } from "@/lib/photos";
import { limited } from "@/lib/rateLimit";

// Valuation requests from the sell pages and the calculator: validated server-side, then emailed to the
// shop with the photos (lib/mail). Without mail settings nothing is sent, and the form tells the visitor so.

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

  const delivered = await sendForm({
    kind: "valuation",
    subject: `Valuation request ${ref}: ${type}${request_.carat ? ` ${request_.carat} ct` : ""} from ${request_.name}`,
    replyTo: request_.email,
    fields: { reference: ref, type, ...request_ },
    photos,
  });
  console.info(`[valuation] ${ref} type=${type} delivered=${delivered} photos=${photos.length} fields=${Object.keys(request_).length}`);
  return NextResponse.json({ ref, delivered });
}
