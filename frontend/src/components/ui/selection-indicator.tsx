"use client";

import * as m from "motion/react-m";

/** The active option's pill. It slides to the next option with a spring that does not overshoot; reduced motion makes it jump. */
export function SelectionIndicator({ layoutId }: { layoutId: string }) {
  return (
    <m.span
      layoutId={layoutId}
      aria-hidden
      // Radius set in style so Motion can keep it round while the pill changes size.
      style={{ borderRadius: 8 }}
      className="absolute inset-0 -z-10 bg-surface shadow-sm dark:bg-line"
      transition={{ type: "spring", bounce: 0, visualDuration: 0.3 }}
    />
  );
}
