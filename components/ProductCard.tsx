"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CroppedImage, type Crop } from "./CroppedImage";
import type { Dictionary } from "@/lib/dictionaries/en";
import { displayName, keySpecs, mediaUrl, type Product } from "@/lib/products";
import { Price, useStore } from "./Store";
import { StoneVideo } from "./StoneVideo";

type T = Dictionary["stones"];

export function ProductCard({ product: p, href, t, crop, preload, level = 3 }: { product: Product; href: string; t: T; crop?: Crop; preload?: boolean; level?: 2 | 3 }) {
  const H = level === 2 ? "h2" : "h3";
  const quick = useRef<HTMLDialogElement>(null);
  // The quick view's video and photo only exist while it's open; otherwise every card on a page
  // would download (and autoplay) its stone video in a hidden dialog.
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (open) quick.current?.showModal();
  }, [open]);
  const name = displayName(p);

  return (
    <article className="group flex flex-col">
      <div className="relative aspect-square overflow-hidden rounded-sm bg-ivory-deep ring-1 ring-line">
        {p.image ? (
          <CroppedImage src={mediaUrl(p.image)} alt={name} crop={crop} preload={preload} sizes="(min-width: 1024px) 25vw, 50vw" />
        ) : (
          !p.video && <p className="absolute inset-0 grid place-items-center text-sm text-platinum-2">{t.noPhoto}</p>
        )}
        {p.video &&
          (p.image ? (
            <StoneVideo src={mediaUrl(p.video)} playOnHover className="absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
          ) : (
            // No photo yet: the video itself is the picture (its first frame), and plays on hover.
            <StoneVideo src={mediaUrl(p.video)} playOnHover still className="absolute inset-0 size-full object-cover" />
          ))}
        <Link href={href} tabIndex={-1} aria-hidden className="absolute inset-0" />
        <WishlistButton id={p.id} t={t} />
      </div>

      <H className="mt-3 text-base leading-tight sm:mt-5 sm:text-xl">
        <Link href={href} className="normal-case hover:text-burgundy">{name}</Link>
      </H>
      <Specs product={p} t={t} />
      <p className="mt-auto pt-3 text-base font-semibold sm:pt-4 sm:text-lg">{p.price ? <Price usd={p.price} /> : null}</p>

      <div className="mt-2 flex flex-wrap items-center gap-x-4 text-xs sm:mt-3 sm:text-sm">
        <CartButton product={p} t={t} />
        {/* Phones: the card already opens the stone, so no quick view. */}
        <button type="button" onClick={() => setOpen(true)} className="hidden py-2 text-platinum-2 underline-offset-4 hover:text-ink hover:underline sm:inline">
          {t.quickView}
        </button>
        <CompareButton id={p.id} t={t} />
      </div>

      <dialog
        ref={quick}
        onClose={() => setOpen(false)}
        aria-label={name}
        onClick={(e) => e.target === quick.current && quick.current.close()}
        className="m-auto w-[min(56rem,calc(100vw-2rem))] rounded-sm bg-ivory-deep p-0 text-ink ring-1 ring-line backdrop:bg-ivory/80"
      >
        {open && (
        <div className="grid md:grid-cols-2">
          <div className="relative aspect-square bg-ivory-deep">
            {p.video ? (
              <StoneVideo src={mediaUrl(p.video)} poster={p.image ? `/_next/image/?url=${encodeURIComponent(mediaUrl(p.image))}&w=640&q=75` : undefined} className="size-full object-cover" />
            ) : (
              p.image && <Image src={mediaUrl(p.image)} alt={name} fill sizes="28rem" className="object-cover" />
            )}
          </div>
          <div className="flex flex-col p-8">
            <button type="button" onClick={() => quick.current?.close()} className="self-end text-sm text-platinum-2 hover:text-ink">
              {t.close}
            </button>
            <h3 className="mt-2 text-3xl normal-case">{name}</h3>
            <Specs product={p} t={t} />
            <p className="mt-4 text-xl font-semibold">{p.price ? <Price usd={p.price} /> : null}</p>
            <div className="mt-auto flex flex-wrap gap-3 pt-8">
              <CartButton product={p} t={t} solid />
              <Link href={href} className="btn btn-secondary">{t.viewStone}</Link>
            </div>
          </div>
        </div>
        )}
      </dialog>
    </article>
  );
}

function Specs({ product, t }: { product: Product; t: T }) {
  return (
    <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs sm:mt-3 sm:gap-x-6 sm:gap-y-1 sm:text-sm">
      {keySpecs(product).map(([key, value]) => (
        <div key={key} className="contents">
          <dt className="text-platinum-2">{t.specs[key]}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function CartButton({ product, t, solid }: { product: Product; t: T; solid?: boolean }) {
  const { cart, toggle } = useStore();
  if (!product.in_stock) return <span className="text-platinum-2">{t.outOfStock}</span>;
  const inCart = cart.includes(product.id);
  return (
    <button
      type="button"
      aria-pressed={inCart}
      onClick={() => toggle("cart", product.id)}
      className={solid ? "btn btn-primary" : "py-2 font-semibold text-burgundy underline-offset-4 hover:underline"}
    >
      {inCart ? t.added : t.addToCart}
    </button>
  );
}

export function CompareButton({ id, t }: { id: number; t: T }) {
  const { compare, toggle } = useStore();
  const on = compare.includes(id);
  return (
    <button type="button" aria-pressed={on} onClick={() => toggle("compare", id)} className="py-2 text-platinum-2 underline-offset-4 hover:text-ink hover:underline aria-pressed:text-ink">
      {on ? t.comparing : t.compare}
    </button>
  );
}

export function WishlistButton({ id, t, className = "absolute right-2 top-2 size-8 sm:right-3 sm:top-3 sm:size-10" }: { id: number; t: T; className?: string }) {
  const { wishlist, toggle } = useStore();
  const on = wishlist.includes(id);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? t.wishlisted : t.wishlist}
      onClick={() => toggle("wishlist", id)}
      className={`${className} grid place-items-center rounded-full bg-ivory/70 text-ink backdrop-blur hover:text-burgundy aria-pressed:text-burgundy`}
    >
      <svg viewBox="0 0 24 24" className="size-5 stroke-current [stroke-width:1.5]" fill={on ? "currentColor" : "none"} aria-hidden>
        <path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" />
      </svg>
    </button>
  );
}
