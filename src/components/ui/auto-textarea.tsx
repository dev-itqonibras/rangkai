"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface AutoTextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  maxHeight?: number;
}

export const AutoTextarea = React.forwardRef<
  HTMLTextAreaElement,
  AutoTextareaProps
>(({ className, maxHeight = 160, value, onChange, rows = 2, ...props }, ref) => {
  const innerRef = React.useRef<HTMLTextAreaElement | null>(null);

  const setRefs = React.useCallback(
    (node: HTMLTextAreaElement | null) => {
      innerRef.current = node;
      if (typeof ref === "function") {
        ref(node);
      } else if (ref) {
        ref.current = node;
      }
    },
    [ref]
  );

  const resize = React.useCallback(() => {
    const el = innerRef.current;
    if (!el) return;
    el.style.height = "auto";
    const nextHeight = Math.min(el.scrollHeight, maxHeight);
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? "auto" : "hidden";
  }, [maxHeight]);

  React.useEffect(() => {
    resize();
  }, [value, resize]);

  return (
    <textarea
      ref={setRefs}
      rows={rows}
      value={value}
      onChange={(e) => {
        onChange?.(e);
        resize();
      }}
      className={cn("resize-none overflow-hidden", className)}
      {...props}
    />
  );
});

AutoTextarea.displayName = "AutoTextarea";
