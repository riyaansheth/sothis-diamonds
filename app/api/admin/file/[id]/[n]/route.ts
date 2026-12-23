import { readFile } from "node:fs/promises";
import { isAdmin } from "@/lib/admin";
import { photo } from "@/lib/inbox";

// A photo attached to a saved message; admins only, never cached.
export async function GET(_: Request, { params }: { params: Promise<{ id: string; n: string }> }) {
  if (!(await isAdmin())) return new Response("Not found", { status: 404 });
  const { id, n } = await params;
  const p = photo(Number(id), Number(n));
  const body = p ? await readFile(p.path).catch(() => null) : null;
  if (!p || !body) return new Response("Not found", { status: 404 });
  return new Response(body, {
    headers: {
      "Content-Type": p.type,
      "Content-Disposition": `inline; filename="${p.name.replace(/[^\w.\- ]/g, "_")}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
