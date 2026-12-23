import { readFile } from "node:fs/promises";
import nodemailer from "nodemailer";
import { site } from "./site";
import { record, markDelivered, photoPath, type Kind, type Message } from "./inbox";

// Form deliveries to the shop inbox, info@sothisdiamonds.com (where the old site sent every form and
// order), over SMTP. The login is set only on the server (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS;
// MAIL_TO overrides the inbox); without it nothing is sent and the forms say so. Never logs the
// message or the sender's details.

const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
const MAIL_TO = process.env.MAIL_TO || site.email;
// "[TEST SITE]" on the test server, so its form tests are told apart in the shared inbox.
const PREFIX = process.env.MAIL_SUBJECT_PREFIX ? `${process.env.MAIL_SUBJECT_PREFIX} ` : "";
export const mailConfigured = Boolean(SMTP_HOST && SMTP_USER && SMTP_PASS);

const transport = mailConfigured
  ? // Port 465 is TLS from the start; 587 (what the old site used with Google) upgrades with STARTTLS.
    nodemailer.createTransport({ host: SMTP_HOST, port: Number(SMTP_PORT || 587), secure: Number(SMTP_PORT || 587) === 465, requireTLS: Number(SMTP_PORT || 587) !== 465, auth: { user: SMTP_USER, pass: SMTP_PASS } })
  : null;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Emails a form to the shop; the visitor's address is the Reply-To. Returns whether it was sent.
 *  Every message is also saved for the admin page first (lib/inbox), even if the email then fails. */
export async function sendForm({ kind, ref, subject, replyTo, fields, photos }: { kind: Kind; ref?: string; subject: string; replyTo: string; fields: Record<string, string>; photos: File[] }) {
  const id = await record({ kind, ref, subject, replyTo, fields, photos });
  const attachments = await Promise.all(photos.map(async (p) => ({ filename: p.name, content: Buffer.from(await p.arrayBuffer()), contentType: p.type || undefined })));
  const sent = await deliver({ subject, replyTo, fields, attachments });
  markDelivered(id, sent);
  return sent;
}

/** Emails a message that was saved earlier (a valuation once its fee is paid), photos read from disk. */
export async function sendSaved(m: Message, subject = m.subject) {
  const attachments = (
    await Promise.all(
      m.photos.map(async (p) => {
        const file = photoPath(p);
        const content = file ? await readFile(file).catch(() => null) : null;
        return content ? { filename: p.name, content, contentType: p.type } : null;
      }),
    )
  ).filter((a) => a !== null);
  const sent = await deliver({ subject, replyTo: m.reply_to, fields: m.fields, attachments });
  markDelivered(m.id, sent);
  return sent;
}

type Attachment = { filename: string; content: Buffer; contentType?: string };

async function deliver({ subject, replyTo, fields, attachments }: { subject: string; replyTo: string; fields: Record<string, string>; attachments: Attachment[] }) {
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
      subject: `${PREFIX}${subject}`.replace(/[\r\n]+/g, " "),
      text,
      html,
      attachments,
    });
    return true;
  } catch (e) {
    console.error(`[mail] send failed: ${(e as Error).message}`);
    return false;
  }
}

const signature = `\n\n--\n${site.name}\n${site.address.street}, ${site.address.postcode} ${site.address.city}, ${site.address.country}\n${site.phones[0]}\n${site.url.replace("https://", "")}`;

/** A reply typed on the admin page, emailed to the customer from the shop address (it lands in the
 *  account's Sent folder like any other mail). Replies to it come back to info@. */
export async function sendReply({ to, subject, body }: { to: string; subject: string; body: string }) {
  if (!transport) return false;
  const text = `${body.trim()}${signature}`;
  try {
    await transport.sendMail({
      from: `"${site.name}" <${SMTP_USER}>`,
      to,
      replyTo: MAIL_TO,
      subject: `${PREFIX}${subject}`.replace(/[\r\n]+/g, " "),
      text,
      html: `<div style="font:15px/1.5 sans-serif;white-space:pre-wrap">${esc(text)}</div>`,
    });
    return true;
  } catch (e) {
    console.error(`[mail] reply failed: ${(e as Error).message}`);
    return false;
  }
}
