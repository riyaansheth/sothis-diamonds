import { NextResponse } from "next/server";
import { sendForm } from "@/lib/mail";
import { checkPhotos } from "@/lib/photos";
import { limited } from "@/lib/rateLimit";

// Contact messages, with optional photos: validated, then emailed to the shop (lib/mail). Without mail
// settings nothing is sent and the response says so.

export async function POST(request: Request) {
  if (limited(request)) return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Expected a form submission." }, { status: 400 });
  }
  const str = (k: string, max = 200) => String(form.get(k) ?? "").trim().slice(0, max);
  const errors = ["name", "phone", "message"].filter((k) => !str(k));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str("email"))) errors.push("email");
  const { photos, errors: photoErrors } = checkPhotos(form);
  errors.push(...photoErrors);
  if (errors.length) return NextResponse.json({ error: "Invalid request.", fields: errors }, { status: 422 });

  const fields = Object.fromEntries(["name", "email", "phone", "contactBy", "lang"].map((k) => [k, str(k)]));
  const delivered = await sendForm({
    kind: "contact",
    subject: `Website message from ${str("name", 80)}`,
    replyTo: str("email"),
    fields: { ...fields, message: str("message", 4000) },
    photos,
  });
  console.info(`[contact] delivered=${delivered} photos=${photos.length}`);
  return NextResponse.json({ delivered });
}
