import Link from "next/link";
import { site } from "@/lib/site";

export type Crumb = { label: string; href: string };

/** Visible trail plus BreadcrumbList structured data. The last crumb is the current page. */
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.label, item: `${site.url}${c.href}` })),
  };
  return (
    <nav aria-label="Breadcrumb" className="text-sm text-platinum-2">
      <ol className="flex items-center gap-x-2">
        {items.map((c, i) => (
          // The current page stays on the trail's line and is cut short with an ellipsis (long product names).
          <li key={c.href} className={`flex items-center gap-2 ${i === items.length - 1 ? "min-w-0 flex-1" : ""}`}>
            {i > 0 && <span aria-hidden className="text-white">/</span>}
            {i === items.length - 1 ? (
              <span aria-current="page" className="truncate text-ink">{c.label}</span>
            ) : (
              <Link href={c.href} className="shrink-0 whitespace-nowrap hover:text-burgundy">{c.label}</Link>
            )}
          </li>
        ))}
      </ol>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </nav>
  );
}
