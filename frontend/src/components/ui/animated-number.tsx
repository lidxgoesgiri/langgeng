"use client";

import { animate, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";

/**
 * A number that tweens to each new value and renders every frame through `format`, so the locale
 * format holds throughout and the last frame is exactly `format(value)`. A new value interrupts the
 * running tween and continues from what is on screen. The final text also reserves the width (no
 * layout shift) and is what screen readers get.
 */
export function AnimatedNumber({
  value,
  format,
  duration,
  from = value,
  run = true,
  testId,
}: {
  value: number;
  format: (v: number) => string;
  duration: number;
  /** Shown before the first tween, e.g. 0 for a count-up. */
  from?: number;
  /** Hold the first tween until true, e.g. until the number is in view. */
  run?: boolean;
  testId?: string;
}) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(from);
  const onScreen = useRef(from);
  useEffect(() => {
    if (reduce || !run) return;
    const controls = animate(onScreen.current, value, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => {
        onScreen.current = v;
        setShown(v);
      },
      onComplete: () => {
        onScreen.current = value;
        setShown(value);
      },
    });
    return () => controls.stop();
  }, [value, duration, reduce, run]);
  const final = format(value);
  return (
    <>
      <span className="sr-only">{final}</span>
      <span aria-hidden className="inline-grid whitespace-nowrap">
        <span className="invisible col-start-1 row-start-1">{final}</span>
        <span data-testid={testId} className="col-start-1 row-start-1">
          {reduce ? final : format(shown)}
        </span>
      </span>
    </>
  );
}
