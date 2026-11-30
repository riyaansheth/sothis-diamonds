"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { useNear } from "@/lib/useNear";

// The visitor's stone in 3D, built as they describe it: the shape sets the cut, the carat its size,
// the colour grade (or a picked colour) its tint. Until they describe it, a white round brilliant.

const Stone3D = dynamic(() => import("./Stone3D"), { ssr: false });

/** Same tints as the colour chips: D reads white, N–Z light yellow; fancy is a deeper yellow. */
function tint(colour: string | undefined, grades: string[]) {
  const i = colour ? grades.indexOf(colour) : -1;
  if (i < 0) return "#ffffff";
  if (i > 10) return "hsl(44, 90%, 62%)";
  return `hsl(48, ${Math.round((i / 10) * 75)}%, ${100 - i * 2.5}%)`;
}

export type StoneSpec = { shape?: string; carat?: string; colour?: string; hue?: string; grades: string[] };

export function StonePreview({ shape, carat, colour, hue, grades, className, zoom = 1 }: StoneSpec & { className?: string; zoom?: number }) {
  const ct = Number.parseFloat((carat ?? "").replace(",", "."));
  // Size grows with the cube root of the weight (its diameter), within the frame; unknown weight shows as about 5 ct.
  const size = ct > 0 ? Math.min(1.12, Math.max(0.7, 0.72 + 0.16 * Math.cbrt(ct))) : 1;

  const box = useRef<HTMLDivElement>(null);
  const near = useNear(box);
  return (
    <div ref={box} className={`relative aspect-square ${className ?? ""}`}>
      {/* Shapes it has no model for ("Other", "I don't know") show as a round. */}
      {near && <Stone3D shape={shape || "Round"} color={hue || tint(colour, grades)} size={size * zoom} className="absolute inset-0" />}
    </div>
  );
}

// The valuation form announces the stone being described; a stage elsewhere on the page shows it.
const EVENT = "sothis:stone";
type Announced = StoneSpec | null;
let last: Announced = null;

export function announceStone(spec: Announced) {
  last = spec;
  window.dispatchEvent(new CustomEvent<Announced>(EVENT, { detail: spec }));
}

/** The described stone, large, beside the form (sell pages). Nothing while the item isn't a stone. */
/** `reserve`: the form on this page always describes a stone, so its space is kept from the first paint
 *  (otherwise the form below jumps down when the stone arrives). */
export function StoneStage({ unknown, reserve = false }: { unknown: string; reserve?: boolean }) {
  const [spec, setSpec] = useState<Announced>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- pick up what the form already announced
    setSpec(last);
    const on = (e: Event) => setSpec((e as CustomEvent<Announced>).detail);
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  if (!spec && !reserve) return null;
  return (
    // As large as the space left under the text allows (the column is sticky, so it stays in view).
    <figure aria-hidden className="mx-auto mt-4 w-52 lg:mx-0 lg:w-[min(100%,34rem,calc(100svh-31rem))] lg:min-w-64">
      {spec ? <StonePreview {...spec} zoom={1.3} className="w-full" /> : <div className="aspect-square w-full" />}
      <figcaption className="mt-2 min-h-5 text-center text-sm text-platinum-2">{spec ? [spec.carat && `${spec.carat} ct`, spec.shape, spec.colour].filter((v) => v && v !== unknown).join(", ") : ""}</figcaption>
    </figure>
  );
}
