"use client";

import { useEffect, useRef } from "react";

export default function MatrixBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const sinhalaChars = [
      "අ",
      "ආ",
      "ඉ",
      "උ",
      "එ",
      "ඔ",
      "ක",
      "ග",
      "ත",
      "ද",
      "න",
      "ප",
      "ම",
      "ය",
      "ර",
      "ල",
      "ව",
      "ස",
      "හ",
    ];
    const englishChars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
    const timecodeChars = "0123456789:,-".split("");

    const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const fontSize = 15;
    const columnWidth = 22;
    const frameIntervalMs = 95;

    let width = 0;
    let height = 0;
    let columns = 0;
    let drops: number[] = [];
    let lastFrameTime = 0;
    let rafId: number | null = null;

    function pickChar() {
      const roll = Math.random();
      if (roll < 0.55) {
        return englishChars[Math.floor(Math.random() * englishChars.length)];
      }
      if (roll < 0.8) {
        return sinhalaChars[Math.floor(Math.random() * sinhalaChars.length)];
      }
      return timecodeChars[Math.floor(Math.random() * timecodeChars.length)];
    }

    const coarsePointerQuery = window.matchMedia("(pointer: coarse)");

    function resizeCanvas() {
      if (!canvas || !ctx) return;
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width || window.innerWidth));
      height = Math.max(1, Math.round(rect.height || window.innerHeight));
      const isPhone = coarsePointerQuery.matches || Math.min(width, height) < 640;
      const dpr = isPhone ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      columns = Math.ceil(width / columnWidth);
      const nextDrops = new Array<number>(columns);
      for (let i = 0; i < columns; i++) {
        nextDrops[i] =
          i < drops.length && drops[i] * fontSize <= height
            ? drops[i]
            : Math.floor(Math.random() * -(height / fontSize));
      }
      drops = nextDrops;

      ctx.fillStyle = darkQuery.matches ? "#1C1C1E" : "#F5F5F7";
      ctx.fillRect(0, 0, width, height);

      if (rafId === null) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    }

    function drawFrame(now: number) {
      rafId = window.requestAnimationFrame(drawFrame);
      if (!ctx || document.hidden || now - lastFrameTime < frameIntervalMs) {
        return;
      }
      lastFrameTime = now;

      const isDark = darkQuery.matches;
      ctx.fillStyle = isDark
        ? "rgba(28, 28, 30, 0.14)"
        : "rgba(245, 245, 247, 0.16)";
      ctx.fillRect(0, 0, width, height);

      ctx.font = `500 ${fontSize}px "Sinhala Sangam MN", "Noto Sans Sinhala", "Inter", monospace`;
      ctx.textAlign = "center";

      const darkTrailPalette = [
        "rgba(10, 132, 255, 0.45)", // Apple Blue (#0A84FF)
        "rgba(92, 174, 255, 0.36)", // Apple Light Blue (#5CAEFF)
        "rgba(152, 152, 157, 0.30)", // Apple Gray (#98989D)
      ];
      const lightTrailPalette = [
        "rgba(0, 122, 255, 0.32)", // Apple Blue (#007AFF)
        "rgba(0, 98, 204, 0.26)", // Apple Deep Blue (#0062CC)
        "rgba(110, 110, 115, 0.22)", // Apple Gray (#6E6E73)
      ];

      const isPhone = coarsePointerQuery.matches || Math.min(width, height) < 640;
      const centerHalfWidth = 336; // max-w-2xl (672px) / 2
      const centerLeft = width * 0.5 - centerHalfWidth;
      const centerRight = width * 0.5 + centerHalfWidth;

      for (let i = 0; i < columns; i++) {
        const y = drops[i] * fontSize;
        const x = i * columnWidth + columnWidth * 0.5;
        if (y > 0 && (isPhone || x < centerLeft || x > centerRight)) {
          const char = pickChar();
          ctx.fillStyle = isDark
            ? darkTrailPalette[i % darkTrailPalette.length]
            : lightTrailPalette[i % lightTrailPalette.length];
          ctx.fillText(char, x, y);
        }

        if (y > height && Math.random() > 0.965) {
          drops[i] = Math.floor(Math.random() * -12);
        } else {
          drops[i] += 1;
        }
      }
    }

    let orientationTimer: number | null = null;
    const handleOrientationChange = () => {
      if (orientationTimer !== null) {
        window.clearTimeout(orientationTimer);
      }
      orientationTimer = window.setTimeout(resizeCanvas, 120);
    };

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(resizeCanvas)
        : null;
    resizeObserver?.observe(canvas);

    resizeCanvas();
    window.addEventListener("resize", resizeCanvas, { passive: true });
    window.addEventListener("orientationchange", handleOrientationChange, {
      passive: true,
    });
    if (typeof darkQuery.addEventListener === "function") {
      darkQuery.addEventListener("change", resizeCanvas);
    }

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      if (orientationTimer !== null) {
        window.clearTimeout(orientationTimer);
      }
      resizeObserver?.disconnect();
      window.removeEventListener("resize", resizeCanvas);
      window.removeEventListener("orientationchange", handleOrientationChange);
      if (typeof darkQuery.removeEventListener === "function") {
        darkQuery.removeEventListener("change", resizeCanvas);
      }
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      id="matrix-bg"
      className="matrix-bg"
      aria-hidden="true"
    />
  );
}
