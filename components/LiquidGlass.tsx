"use client";

import React from "react";
import { Glass } from "glisse";

/**
 * Liquid Glass Card powered by Glisse's `Glass` primitive.
 */
export function LiquidGlassCard({
  children,
  className = "",
  hoverScale = false,
  onDragOver,
  onDragLeave,
  onDrop,
}: {
  children: React.ReactNode;
  className?: string;
  hoverScale?: boolean;
  onDragOver?: React.DragEventHandler<HTMLDivElement>;
  onDragLeave?: React.DragEventHandler<HTMLDivElement>;
  onDrop?: React.DragEventHandler<HTMLDivElement>;
}) {
  return (
    <Glass
      variant="regular"
      interactive={hoverScale}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      style={{ backgroundColor: "var(--color-surface)" }}
      className={`rounded-[24px] text-[#1D1D1F] dark:text-white ${className}`}
    >
      {children}
    </Glass>
  );
}
