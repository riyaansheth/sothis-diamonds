"use client";

import { useEffect, useState, type RefObject } from "react";

/** True once the element comes within `margin` of the screen (and stays true): heavy pieces such as the
 *  3D stones load their code only when the visitor gets near them, not with the page. */
export function useNear(ref: RefObject<Element | null>, margin = "600px") {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: margin });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, margin, near]);
  return near;
}
