import nodemailer from "nodemailer";
import { site } from "./site";

// Form deliveries to the shop inbox, info@sothisdiamonds.com (where the old site sent every form and
// order), over SMTP. The login is set only on the server (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS;
// MAIL_TO overrides the inbox); without it nothing is sent and the forms say so. Never logs the
// message or the sender's details.

const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
const MAIL_TO = process.env.MAIL_TO || site.email;
export const mailConfigured = Boolean(SMTP_HOST && SMTP_USER && SMTP_PASS);

const transport = mailConfigured
  ? nodemailer.createTransport({ host: SMTP_HOST, port: Number(SMTP_PORT || 465), secure: Number(SMTP_PORT || 465) === 465, auth: { user: SMTP_USER, pass: SMTP_PASS } })
  : null;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Emails a form to the shop; the visitor's address is the Reply-To. Returns whether it was sent. */
export async function sendForm({ subject, replyTo, fields, photos }: { subject: string; replyTo: string; fields: Record<string, string>; photos: File[] }) {
  if (!transport) return false;
  const rows = Object.entries(fields).filter(([, v]) => v);
  const text = rows.map(([k, v]) => `${k}: ${v}`).join("\n");
  const html = `<table cellpadding="6" style="border-collapse:collapse;font:14px sans-serif">${rows
    .map(([k, v]) => `<tr><th align="left" valign="top" style="color:#666">${esc(k)}</th><td style="white-space:pre-wrap">${esc(v)}</td></tr>`)
    .join("")}</table>`;
  try {
    await transport.sendMail({
      from: `"Sothis Diamonds website" <${SMTP_USER}>`,
      to: MAIL_TO,
      replyTo,
      subject: subject.replace(/[\r\n]+/g, " "),
      text,
      html,
      attachments: await Promise.all(photos.map(async (p) => ({ filename: p.name, content: Buffer.from(await p.arrayBuffer()), contentType: p.type || undefined }))),
    });
    return true;
  } catch (e) {
    console.error(`[mail] send failed: ${(e as Error).message}`);
    return false;
  }
}
