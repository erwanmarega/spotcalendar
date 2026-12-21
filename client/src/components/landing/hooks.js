import { useEffect, useRef, useState } from "react";

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

const getMediaQuery = (query) =>
  typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia(query)
    : null;

export function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => Boolean(getMediaQuery(query)?.matches));

  useEffect(() => {
    const mq = getMediaQuery(query);
    if (!mq) return undefined;
    const onChange = () => setMatches(mq.matches);
    onChange();
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, [query]);

  return matches;
}

export function useReducedMotion() {
  return useMediaQuery("(prefers-reduced-motion: reduce)");
}

/**
 * Scroll progress of an element, written to the CSS custom property `--p` (0 → 1) on that element,
 * without re-rendering React on every frame.
 *
 * mode "runway": 0 when the element's top reaches the viewport top, 1 when its bottom reaches the
 *                viewport bottom. Use on a `.sc-runway` that wraps a sticky `.sc-stage`.
 * mode "view":   0 when the element's top enters the viewport bottom, 1 when its bottom leaves the top.
 *
 * `onProgress(p)` is optional and called at most once per animation frame; keep it cheap and only
 * set React state when a derived value (e.g. a step index) actually changes.
 * With reduced motion, `--p` is pinned to `reducedValue` (default 1 = final state) and no listener runs.
 */
export function useScrollProgress(ref, { mode = "runway", onProgress, disabled = false, reducedValue = 1 } = {}) {
  const reduced = useReducedMotion() || disabled;
  const cbRef = useRef(onProgress);
  cbRef.current = onProgress;

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;

    if (reduced) {
      el.style.setProperty("--p", String(reducedValue));
      cbRef.current?.(reducedValue);
      return undefined;
    }

    let frame = 0;
    let last = -1;

    const measure = () => {
      frame = 0;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      const p =
        mode === "view"
          ? clamp01((vh - rect.top) / (vh + rect.height))
          : clamp01(-rect.top / Math.max(1, rect.height - vh));
      const rounded = Math.round(p * 1000) / 1000;
      if (rounded === last) return;
      last = rounded;
      el.style.setProperty("--p", String(rounded));
      cbRef.current?.(rounded);
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [ref, mode, reduced, reducedValue]);

  return reduced;
}

/**
 * Adds the `is-in` class once the element enters the viewport (pairs with `.sc-reveal`).
 * Returns a ref to attach. Falls back to visible when IntersectionObserver is missing.
 */
export function useInView({ threshold = 0.2, rootMargin = "0px 0px -10% 0px" } = {}) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (typeof IntersectionObserver === "undefined") {
      el.classList.add("is-in");
      return undefined;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold, rootMargin }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [threshold, rootMargin]);

  return ref;
}

/** Map progress p into a sub-range [start, end] → 0..1 (handy for staged animations). */
export const segment = (p, start, end) => clamp01((p - start) / Math.max(1e-6, end - start));
