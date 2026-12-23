import { NextResponse } from "next/server";
import { sendForm } from "@/lib/mail";
import { limited } from "@/lib/rateLimit";

// Newsletter sign-ups: the address and the consent it was given with, emailed to the shop inbox.
export async function POST(request: Request) {
  if (limited(request)) return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Expected a form submission." }, { status: 400 });
  }
  const email = String(form.get("email") ?? "").trim().slice(0, 200);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !form.get("consent")) return NextResponse.json({ error: "Invalid request." }, { status: 422 });
  const delivered = await sendForm({
    kind: "newsletter",
    subject: "Newsletter sign-up",
    replyTo: email,
    fields: { email, consent: "Agreed to receive emails (website form)", date: new Date().toISOString(), page: request.headers.get("referer") ?? "" },
    photos: [],
  });
  return NextResponse.json({ delivered });
}
