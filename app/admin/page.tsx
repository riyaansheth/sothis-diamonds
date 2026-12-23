import { adminConfigured, isAdmin } from "@/lib/admin";
import { list, type Message } from "@/lib/inbox";

// Every message the website has sent to info@ (contact, valuation, newsletter, orders), newest first,
// with date and time (Brussels), all fields and photos. Behind the admin password.

const KINDS = [
  ["", "All"],
  ["contact", "Contact"],
  ["valuation", "Valuations"],
  ["order", "Orders"],
  ["newsletter", "Newsletter"],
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
          {error && <p className="text-sm text-red-400">{error === "wait" ? "Too many attempts. Try again in 15 minutes." : "Wrong password."}</p>}
          <button className="rounded bg-wine px-4 py-2 font-medium text-on-accent hover:bg-wine-2">Sign in</button>
        </form>
      )}
    </main>
  );
}

function Row({ m }: { m: Message }) {
  const name = m.fields.name || m.fields.customer || "";
  return (
    <details className="group border-b border-line">
      <summary className="grid cursor-pointer list-none grid-cols-[9.5rem_6rem_1fr] items-baseline gap-3 px-2 py-3 hover:bg-ivory-deep max-md:grid-cols-[1fr_auto] max-md:gap-1">
        <time dateTime={m.created_at} className="text-sm tabular-nums text-platinum-2">{when(m.created_at)}</time>
        <span className="text-xs uppercase tracking-wide text-platinum-2 max-md:order-first max-md:col-span-2">{m.kind}{m.photos.length ? ` · ${m.photos.length} photo${m.photos.length > 1 ? "s" : ""}` : ""}</span>
        <span className="min-w-0 max-md:col-span-2">
          <span className="block truncate">{m.subject}</span>
          <span className="block truncate text-sm text-platinum-2">
            {[name, m.reply_to].filter(Boolean).join(" · ")}
            {!m.delivered && <span className="ml-2 text-red-400">email not delivered</span>}
          </span>
        </span>
      </summary>
      <div className="px-2 pb-5">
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
        {m.reply_to && (
          <a href={`mailto:${m.reply_to}?subject=${encodeURIComponent(`Re: ${m.subject}`)}`} className="mt-4 inline-block rounded border border-line px-3 py-1.5 text-sm hover:bg-ivory-deep">Reply by email</a>
        )}
      </div>
    </details>
  );
}

export default async function AdminPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  if (!(await isAdmin())) return <Login error={sp.error} />;

  const kind = KINDS.some(([k]) => k && k === sp.kind) ? sp.kind : undefined;
  const q = sp.q?.trim().slice(0, 100) || undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const { total, rows, counts } = list({ kind, q, page });
  const pages = Math.max(1, Math.ceil(total / 50));
  const all = Object.values(counts).reduce((a, b) => a + b, 0);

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
        <button className="rounded border border-line px-4 py-2 hover:bg-ivory-deep">Search</button>
      </form>

      {rows.length === 0 ? (
        <p className="py-12 text-center text-platinum-2">{q || kind ? "No messages match." : "No messages yet. Every form sent from the website from now on appears here."}</p>
      ) : (
        <section className="border-t border-line">{rows.map((m) => <Row key={m.id} m={m} />)}</section>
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
