import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

// Every email the site sends to the shop (contact, valuation, newsletter, orders) is also kept here, with
// its date and time and any photos, for the admin page (/admin/). Kept even when the email itself fails,
// so nothing is lost. A SQLite file on the server (DATA_DIR, /srv/sothis/data there; .data locally),
// never in git. Saving never blocks or breaks the email: errors are logged without the contents.

export type Kind = "contact" | "valuation" | "newsletter" | "order";
export type Photo = { name: string; file: string; type: string; size: number };
export type Message = {
  id: number;
  created_at: string;
  kind: Kind;
  subject: string;
  reply_to: string;
  fields: Record<string, string>;
  photos: Photo[];
  delivered: boolean;
  read_at: string | null;
  /** Paid valuations: "pending" until Stripe confirms, then "paid". Null for everything else. */
  payment: "pending" | "paid" | null;
};

export const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), ".data");
export const FILES_DIR = path.join(DATA_DIR, "files");

let db: DatabaseSync | null = null;
function open() {
  if (db) return db;
  mkdirSync(FILES_DIR, { recursive: true });
  db = new DatabaseSync(path.join(DATA_DIR, "inbox.db"));
  db.exec(`PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL,
      kind TEXT NOT NULL,
      subject TEXT NOT NULL,
      reply_to TEXT NOT NULL DEFAULT '',
      fields TEXT NOT NULL,
      photos TEXT NOT NULL DEFAULT '[]',
      delivered INTEGER NOT NULL DEFAULT 0,
      ref TEXT UNIQUE
    );
    CREATE INDEX IF NOT EXISTS messages_created ON messages (created_at);
    CREATE TABLE IF NOT EXISTS replies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      message_id INTEGER NOT NULL REFERENCES messages (id),
      created_at TEXT NOT NULL,
      to_addr TEXT NOT NULL,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      delivered INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS replies_message ON replies (message_id);`);
  // Added later: when an admin first opened the message (null = unread).
  const cols = db.prepare("PRAGMA table_info(messages)").all() as { name: string }[];
  if (!cols.some((c) => c.name === "read_at")) db.exec("ALTER TABLE messages ADD COLUMN read_at TEXT");
  if (!cols.some((c) => c.name === "payment")) db.exec("ALTER TABLE messages ADD COLUMN payment TEXT");
  return db;
}

/** Saves a message before it is emailed; returns its id (null if saving failed). `ref` (a Stripe session)
 *  makes a retried webhook update the same row instead of adding a copy. */
export async function record({ kind, subject, replyTo, fields, photos, ref, payment }: { kind: Kind; subject: string; replyTo: string; fields: Record<string, string>; photos: File[]; ref?: string; payment?: "pending" }) {
  try {
    const d = open();
    if (ref) {
      const row = d.prepare("SELECT id FROM messages WHERE ref = ?").get(ref) as { id: number } | undefined;
      if (row) return row.id;
    }
    const month = new Date().toISOString().slice(0, 7);
    mkdirSync(path.join(FILES_DIR, month), { recursive: true });
    const saved: Photo[] = [];
    for (const p of photos) {
      const ext = (path.extname(p.name).toLowerCase().match(/^\.[a-z0-9]{1,5}$/) ?? [""])[0];
      const file = `${month}/${randomUUID()}${ext}`;
      await writeFile(path.join(FILES_DIR, file), Buffer.from(await p.arrayBuffer()));
      saved.push({ name: p.name.slice(0, 200), file, type: p.type || "application/octet-stream", size: p.size });
    }
    const r = d
      .prepare("INSERT INTO messages (created_at, kind, subject, reply_to, fields, photos, ref, payment) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .run(new Date().toISOString(), kind, subject, replyTo, JSON.stringify(fields), JSON.stringify(saved), ref ?? null, payment ?? null);
    return Number(r.lastInsertRowid);
  } catch (e) {
    console.error(`[inbox] save failed: ${(e as Error).message}`);
    return null;
  }
}

export function markDelivered(id: number | null, delivered: boolean) {
  if (id == null) return;
  try {
    open().prepare("UPDATE messages SET delivered = MAX(delivered, ?) WHERE id = ?").run(delivered ? 1 : 0, id);
  } catch (e) {
    console.error(`[inbox] update failed: ${(e as Error).message}`);
  }
}

/** Opening a message in the admin marks it read (first time only); "Mark as unread" clears it. */
export function markRead(id: number, read: boolean) {
  if (read) open().prepare("UPDATE messages SET read_at = COALESCE(read_at, ?) WHERE id = ?").run(new Date().toISOString(), id);
  else open().prepare("UPDATE messages SET read_at = NULL WHERE id = ?").run(id);
}

export type Reply = { id: number; message_id: number; created_at: string; to_addr: string; subject: string; body: string; delivered: boolean };

export function message(id: number) {
  const row = open().prepare("SELECT * FROM messages WHERE id = ?").get(id) as Row | undefined;
  return row ? parse(row) : null;
}

/** Stripe confirmed a valuation fee: marks it paid and adds the payment line to its fields. */
export function markPaid(id: number, note: string) {
  const m = message(id);
  if (!m) return null;
  const fields = { ...m.fields, payment: note };
  open().prepare("UPDATE messages SET payment = 'paid', fields = ? WHERE id = ?").run(JSON.stringify(fields), id);
  return { ...m, fields, payment: "paid" as const };
}

/** A reply written on the admin page, saved before it is emailed so the text is never lost. */
export function addReply({ messageId, to, subject, body }: { messageId: number; to: string; subject: string; body: string }) {
  const r = open()
    .prepare("INSERT INTO replies (message_id, created_at, to_addr, subject, body) VALUES (?, ?, ?, ?, ?)")
    .run(messageId, new Date().toISOString(), to, subject, body);
  return Number(r.lastInsertRowid);
}

export function markReplyDelivered(id: number, delivered: boolean) {
  open().prepare("UPDATE replies SET delivered = ? WHERE id = ?").run(delivered ? 1 : 0, id);
}

/** Replies for the messages on the page, oldest first, keyed by message id. */
export function repliesFor(ids: number[]) {
  const out: Record<number, Reply[]> = {};
  if (!ids.length) return out;
  const rows = open()
    .prepare(`SELECT * FROM replies WHERE message_id IN (${ids.map(() => "?").join(",")}) ORDER BY created_at, id`)
    .all(...ids) as (Omit<Reply, "delivered"> & { delivered: number })[];
  for (const r of rows) (out[r.message_id] ??= []).push({ ...r, delivered: r.delivered === 1 });
  return out;
}

type Row = Omit<Message, "fields" | "photos" | "delivered"> & { fields: string; photos: string; delivered: number };
const parse = (r: Row): Message => ({ ...r, fields: JSON.parse(r.fields), photos: JSON.parse(r.photos), delivered: r.delivered === 1 });

/** A saved photo's bytes, for emailing a message after it was saved (paid valuations). */
export const photoPath = (p: Photo) => (p.file.includes("..") ? null : path.join(FILES_DIR, p.file));

/** Newest first; `q` searches subject, sender and every field. */
export function list({ kind, read, q, page, perPage = 50 }: { kind?: string; read?: boolean; q?: string; page: number; perPage?: number }) {
  const d = open();
  const where: string[] = [];
  const args: string[] = [];
  if (read) where.push("read_at IS NOT NULL");
  if (kind) {
    where.push("kind = ?");
    args.push(kind);
  }
  if (q) {
    where.push("(subject LIKE ? ESCAPE '\\' OR reply_to LIKE ? ESCAPE '\\' OR fields LIKE ? ESCAPE '\\')");
    const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    args.push(like, like, like);
  }
  const w = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const total = (d.prepare(`SELECT COUNT(*) AS n FROM messages ${w}`).get(...args) as { n: number }).n;
  const rows = d.prepare(`SELECT * FROM messages ${w} ORDER BY created_at DESC, id DESC LIMIT ${perPage} OFFSET ${(page - 1) * perPage}`).all(...args) as Row[];
  const counts = Object.fromEntries((d.prepare("SELECT kind, COUNT(*) AS n FROM messages GROUP BY kind").all() as { kind: string; n: number }[]).map((r) => [r.kind, r.n]));
  counts.read = (d.prepare("SELECT COUNT(*) AS n FROM messages WHERE read_at IS NOT NULL").get() as { n: number }).n;
  return { total, rows: rows.map(parse), counts };
}

export function photo(id: number, n: number) {
  const row = open().prepare("SELECT photos FROM messages WHERE id = ?").get(id) as { photos: string } | undefined;
  const p = row ? (JSON.parse(row.photos) as Photo[])[n] : undefined;
  return p && !p.file.includes("..") ? { ...p, path: path.join(FILES_DIR, p.file) } : null;
}
