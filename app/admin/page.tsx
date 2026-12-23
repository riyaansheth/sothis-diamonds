import { adminConfigured, isAdmin } from "@/lib/admin";
import { list, repliesFor, type Message, type Reply } from "@/lib/inbox";
import { mailConfigured } from "@/lib/mail";
import MessageRow from "./MessageRow";

// Every message the website has sent to info@ (contact, valuation, newsletter, orders), newest first,
// with date and time (Brussels), all fields and photos. Opened messages turn grey and are listed under
// "Read"; each can be answered from here (the reply is emailed from info@ and kept under the message).
// Behind the admin password.

const KINDS = [
  ["", "All"],
  ["contact", "Contact"],
  ["valuation", "Valuations"],
  ["order", "Orders"],
  ["newsletter", "Newsletter"],
  ["read", "Read"],
] as const;

const when = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Brussels", weekday: "short", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

const href = (p: Record<string, string | number | undefined>) => {
  const s = new URLSearchParams(Object.entries(p).filter(([, v]) => v !== undefined && v !== "" && v !== 1).map(([k, v]) => [k, String(v)]));
  return `/admin/${s.size ? `?${s}` : ""}`;
};

function Login({ error }: { error?: string }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-4">
      <h1 className="mb-6 text-2xl font-semibold">Sothis admin</h1>
      {!adminConfigured ? (
        <p className="text-platinum-2">The admin password isn&apos;t set on this server yet (ADMIN_PASSWORD).</p>
      ) : (
        <form method="post" action="/api/admin/login/" className="flex flex-col gap-3">
          <label htmlFor="pw" className="text-sm text-platinum-2">Password</label>
          <input id="pw" name="password" type="password" autoComplete="current-password" required autoFocus className="rounded border border-line bg-ivory-deep px-3 py-2 text-ink" />
          {error && <p className="text-sm text-red-700">{error === "wait" ? "Too many attempts. Try again in 15 minutes." : "Wrong password."}</p>}
          <button className="rounded bg-wine px-4 py-2 font-medium text-on-accent hover:bg-wine-2">Sign in</button>
        </form>
      )}
    </main>
  );
}

function Row({ m, replies, back, status }: { m: Message; replies: Reply[]; back: string; status?: "sent" | "failed" }) {
  const name = m.fields.name || m.fields.customer || "";
  const canReply = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(m.reply_to);
  const summary = (
      <summary className="grid cursor-pointer list-none grid-cols-[9.5rem_6rem_1fr] items-baseline gap-3 px-4 py-3 hover:bg-ivory max-md:grid-cols-[1fr_auto] max-md:gap-1">
        <time dateTime={m.created_at} className="text-sm tabular-nums text-platinum-2">{when(m.created_at)}</time>
        <span className="text-xs uppercase tracking-wide text-platinum-2 max-md:order-first max-md:col-span-2">{m.kind}{m.photos.length ? ` · ${m.photos.length} photo${m.photos.length > 1 ? "s" : ""}` : ""}</span>
        <span className="min-w-0 max-md:col-span-2">
          <span className="block truncate font-semibold group-data-read:font-normal">{m.subject}</span>
          <span className="block truncate text-sm text-platinum-2">
            {[name, m.reply_to].filter(Boolean).join(" · ")}
            {m.payment === "pending" && <span className="ml-2 text-amber-700">awaiting payment</span>}
            {m.payment === "paid" && <span className="ml-2 text-emerald-700">fee paid</span>}
            {!m.delivered && m.payment !== "pending" && <span className="ml-2 text-red-700">email not delivered</span>}
            {replies.length > 0 && <span className="ml-2 text-emerald-700">replied</span>}
          </span>
        </span>
      </summary>
  );
  return (
    <MessageRow id={m.id} read={Boolean(m.read_at)} open={Boolean(status)} summary={summary}>
      <div className="px-4 pb-5">
        <dl className="grid grid-cols-[10rem_1fr] gap-x-4 gap-y-1.5 text-sm max-md:grid-cols-1">
          {Object.entries(m.fields).filter(([, v]) => v).map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-platinum-2 max-md:mt-2">{k}</dt>
              <dd className="whitespace-pre-wrap break-words">{/^https:\/\//.test(v) ? <a href={v} target="_blank" rel="noreferrer" className="underline">{v}</a> : v}</dd>
            </div>
          ))}
        </dl>
        {m.photos.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-3">
            {m.photos.map((p, i) => (
              <a key={i} href={`/api/admin/file/${m.id}/${i}/`} target="_blank" rel="noreferrer" className="block">
                {/^image\/(jpeg|png|webp)$/.test(p.type) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/api/admin/file/${m.id}/${i}/`} alt={p.name} loading="lazy" className="h-28 w-28 rounded border border-line object-cover" />
                ) : (
                  <span className="flex h-28 w-28 items-center justify-center rounded border border-line p-2 text-center text-xs text-platinum-2">{p.name}</span>
                )}
              </a>
            ))}
          </div>
        )}
        {replies.length > 0 && (
          <ol className="mt-5 flex flex-col gap-3">
            {replies.map((r) => (
              <li key={r.id} className="rounded border border-line bg-ivory p-3 text-sm">
                <p className="mb-1 text-platinum-2">
                  Your reply · <time dateTime={r.created_at}>{when(r.created_at)}</time> · to {r.to_addr}
                  {!r.delivered && <span className="ml-2 text-red-700">not sent</span>}
                </p>
                <p className="whitespace-pre-wrap break-words">{r.body}</p>
              </li>
            ))}
          </ol>
        )}
        {status === "sent" && <p role="status" className="mt-4 text-sm text-emerald-700">Reply sent to {m.reply_to}.</p>}
        {status === "failed" && <p role="alert" className="mt-4 text-sm text-red-700">The reply was saved but the email didn&apos;t go out. Try again, or write from info@ directly.</p>}
        {canReply ? (
          <form method="post" action="/api/admin/reply/" className="mt-5 flex flex-col gap-2">
            <input type="hidden" name="id" value={m.id} />
            <input type="hidden" name="back" value={back} />
            <label htmlFor={`s${m.id}`} className="text-sm text-platinum-2">Reply to {m.reply_to}</label>
            <input id={`s${m.id}`} name="subject" required maxLength={300} defaultValue={`Re: ${m.subject}`} className="rounded border border-line bg-ivory-deep px-3 py-2 text-sm" />
            <textarea name="body" required rows={6} maxLength={20000} aria-label="Reply" placeholder="Write your reply…" className="rounded border border-line bg-ivory-deep px-3 py-2 text-sm" />
            <p className="text-xs text-platinum-2">Sent from {"info@sothisdiamonds.com"} with the shop signature. The customer&apos;s answer comes back to info@.</p>
            <div className="flex flex-wrap items-center gap-3">
              <button disabled={!mailConfigured} className="rounded bg-wine px-4 py-2 text-sm font-medium text-on-accent hover:bg-wine-2 disabled:opacity-50">Send reply</button>
              <button formAction="/api/admin/read/" formNoValidate name="unread" value="1" className="text-sm text-platinum-2 underline">Mark as unread</button>
            </div>
          </form>
        ) : (
          <form method="post" action="/api/admin/read/" className="mt-5">
            <input type="hidden" name="id" value={m.id} />
            <input type="hidden" name="back" value={back} />
            <button name="unread" value="1" className="text-sm text-platinum-2 underline">Mark as unread</button>
          </form>
        )}
      </div>
    </MessageRow>
  );
}

export default async function AdminPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  if (!(await isAdmin())) return <Login error={sp.error} />;

  const kind = KINDS.some(([k]) => k && k === sp.kind) ? sp.kind : undefined;
  const q = sp.q?.trim().slice(0, 100) || undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const read = kind === "read";
  const { total, rows, counts } = list({ kind: read ? undefined : kind, read, q, page });
  const replies = repliesFor(rows.map((m) => m.id));
  const back = href({ kind, q, page });
  const status = (id: number) => (Number(sp.replied) === id ? "sent" : Number(sp.replyfailed) === id ? "failed" : undefined);
  const pages = Math.max(1, Math.ceil(total / 50));
  const all = Object.entries(counts).reduce((a, [k, n]) => (k === "read" ? a : a + n), 0);

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Website messages</h1>
        <form method="post" action="/api/admin/logout/">
          <button className="text-sm text-platinum-2 underline">Sign out</button>
        </form>
      </header>

      <nav className="mb-4 flex flex-wrap gap-2" aria-label="Message type">
        {KINDS.map(([k, label]) => (
          <a key={k} href={href({ kind: k, q })} aria-current={(kind ?? "") === k ? "page" : undefined} className="rounded-full border border-line px-3 py-1 text-sm aria-[current=page]:bg-wine aria-[current=page]:text-on-accent">
            {label} <span className="tabular-nums opacity-70">{k ? (counts[k] ?? 0) : all}</span>
          </a>
        ))}
      </nav>

      <form method="get" action="/admin/" className="mb-6 flex gap-2">
        {kind && <input type="hidden" name="kind" value={kind} />}
        <label htmlFor="q" className="sr-only">Search</label>
        <input id="q" name="q" defaultValue={q} placeholder="Search name, email, phone, reference…" className="min-w-0 flex-1 rounded border border-line bg-ivory-deep px-3 py-2" />
        <button className="rounded border border-line bg-ivory-deep px-4 py-2 hover:bg-ivory">Search</button>
      </form>

      {rows.length === 0 ? (
        <p className="py-12 text-center text-platinum-2">{read && !q ? "No read messages yet. Messages you open are listed here." : q || kind ? "No messages match." : "No messages yet. Every form sent from the website from now on appears here."}</p>
      ) : (
        <section className="overflow-hidden rounded-lg border border-line bg-ivory-deep shadow-sm">{rows.map((m) => <Row key={m.id} m={m} replies={replies[m.id] ?? []} back={back} status={status(m.id)} />)}</section>
      )}

      {pages > 1 && (
        <nav className="mt-6 flex items-center justify-between text-sm" aria-label="Pages">
          {page > 1 ? <a href={href({ kind, q, page: page - 1 })} className="underline">Newer</a> : <span />}
          <span className="text-platinum-2">Page {page} of {pages} · {total} messages</span>
          {page < pages ? <a href={href({ kind, q, page: page + 1 })} className="underline">Older</a> : <span />}
        </nav>
      )}
    </main>
  );
}
