"use client";

import { cn } from "cn";
import { Slider as SliderPrimitive } from "radix-ui";
import * as React from "react";

type Props = React.ComponentProps<typeof SliderPrimitive.Root> & {
  /** Fill from this value instead of from min (e.g. 0 on a −60…+60 scale) so the bar shows direction. */
  origin?: number;
  /** Accessible name and value text go on the thumb, the element with role="slider". */
  thumbProps?: React.ComponentProps<typeof SliderPrimitive.Thumb>;
};

function Slider({ className, defaultValue, value, min = 0, max = 100, origin, thumbProps, ...props }: Props) {
  const values = React.useMemo(() => (Array.isArray(value) ? value : Array.isArray(defaultValue) ? defaultValue : [min, max]), [value, defaultValue, min, max]);
  const at = (v: number) => ((v - min) / (max - min)) * 100;
  const fromOrigin = origin !== undefined && values.length === 1;
  const lo = fromOrigin ? Math.min(at(origin), at(values[0])) : 0;
  const hi = fromOrigin ? Math.max(at(origin), at(values[0])) : 0;

  return (
    <SliderPrimitive.Root
      data-slot="slider"
      defaultValue={defaultValue}
      value={value}
      min={min}
      max={max}
      className={cn("relative flex h-11 w-full touch-none items-center select-none data-disabled:opacity-50", className)}
      {...props}
    >
      <SliderPrimitive.Track data-slot="slider-track" className="relative h-2 grow overflow-hidden rounded-full bg-surface-2 ring-1 ring-line ring-inset">
        {fromOrigin ? (
          <span data-slot="slider-range" className="absolute inset-y-0 rounded-full bg-primary" style={{ left: `${lo}%`, width: `${hi - lo}%` }} />
        ) : (
          <SliderPrimitive.Range data-slot="slider-range" className="absolute h-full rounded-full bg-primary" />
        )}
        {fromOrigin && <span aria-hidden className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-ink-3/60" style={{ left: `${at(origin)}%` }} />}
      </SliderPrimitive.Track>
      {values.map((_, i) => (
        <SliderPrimitive.Thumb
          key={i}
          data-slot="slider-thumb"
          {...thumbProps}
          className="block size-5 shrink-0 cursor-grab rounded-full border-2 border-primary bg-surface shadow-sm transition-[box-shadow,scale] duration-150 hover:ring-4 hover:ring-primary/20 focus-visible:ring-4 focus-visible:ring-primary/25 active:scale-110 active:cursor-grabbing disabled:pointer-events-none"
        />
      ))}
    </SliderPrimitive.Root>
  );
}

export { Slider };
