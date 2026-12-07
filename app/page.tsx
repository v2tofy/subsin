"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Captions,
  ChevronDown,
  Download,
  ExternalLink,
  Film,
  FolderOpen,
  Languages,
  Lock,
  Upload,
} from "lucide-react";
import { LiquidGlassCard } from "@/components/LiquidGlass";
import MatrixBackground from "@/components/MatrixBackground";
import HeaderAuth from "@/components/HeaderAuth";
import { supabase } from "@/lib/supabase";

interface UsageStats {
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cost: string;
}

const AD_DIRECT_LINK = "https://uplcm.com/4/10764607";

const FAQ_ITEMS = [
  {
    q: "Are subtitle timestamps kept intact?",
    a: "Yes. Every original cue timestamp stays 100% locked so your translated subtitles stay in sync.",
  },
  {
    q: "Which video players support the downloaded .si.srt file?",
    a: "VLC, MX Player, PotPlayer, IINA, and most smart TVs and media players support UTF-8 .srt files.",
  },
  {
    q: "Is my .srt file stored on your servers?",
    a: "No. Your subtitle file is processed only for translation and downloaded directly to your device.",
  },
];

export default function Home() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const prefersReducedMotion = useReducedMotion();

  const [accessToken, setAccessToken] = useState<string | null | undefined>(
    undefined
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: "info" | "success" | "error";
    text: string;
  } | null>(null);

  const [isTranslating, setIsTranslating] = useState(false);
  const [adClicks, setAdClicks] = useState(0);
  const [adModalOpen, setAdModalOpen] = useState(false);
  const [adCountdown, setAdCountdown] = useState(5);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);
  const [usage, setUsage] = useState<UsageStats | null>(null);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setAccessToken(data.session?.access_token ?? null);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const token = session?.access_token ?? null;
      setAccessToken(token);
      if (!token) {
        setSelectedFile(null);
        setAdClicks(0);
        setAdModalOpen(false);
        setUsage(null);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const isAuthLoading = accessToken === undefined;
  const isAuthenticated = Boolean(accessToken);

  const handleBrowseClick = () => {
    if (isAuthLoading) return;
    if (!isAuthenticated) {
      router.push("/login");
      return;
    }
    fileInputRef.current?.click();
  };

  const processFile = (file: File) => {
    if (isAuthLoading) return;
    if (!isAuthenticated) {
      router.push("/login");
      return;
    }
    const ext = file.name.split(".").pop()?.toLowerCase();
    if (ext !== "srt") {
      setFeedback({
        type: "error",
        text: "Please upload a valid .srt file.",
      });
      return;
    }

    if (file.size > 1_000_000) {
      setFeedback({
        type: "error",
        text: "File is too large. Maximum allowed size is 1 MB.",
      });
      return;
    }

    setSelectedFile(file);
    setAdClicks(0);
    setFeedback(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    processFile(file);
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const handleTranslateClick = () => {
    if (!isAuthenticated) {
      router.push("/login");
      return;
    }
    if (!selectedFile || isTranslating) return;
    window.open(AD_DIRECT_LINK, "_blank", "noopener,noreferrer");

    const nextClicks = adClicks + 1;
    if (nextClicks < 3) {
      setAdClicks(nextClicks);
      setFeedback({
        type: "info",
        text: `Ad step ${nextClicks}/3 completed. Click Translate ${3 - nextClicks} more time${3 - nextClicks === 1 ? "" : "s"} to unlock.`,
      });
      return;
    }

    setAdClicks(0);
    setAdCountdown(5);
    setAdModalOpen(true);
  };

  const handleTranslate = async () => {
    if (!selectedFile || !accessToken) return;

    setIsTranslating(true);
    setFeedback({ type: "info", text: "Parsing .srt file..." });

    try {
      const text = await selectedFile.text();
      const response = await fetch("/api/translate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ srtText: text }),
      });

      if (!response.ok && response.headers.get("content-type")?.includes("application/json")) {
        const errData = await response.json();
        throw new Error(errData?.error || `Translation error: ${response.status}`);
      }

      if (!response.body) {
        throw new Error("Streaming response not available.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let translatedSrt = "";
      let finalUsage: {
        model?: string;
        promptTokens?: number;
        completionTokens?: number;
        totalTokens?: number;
        cost?: number;
      } | null = null;

      const processStreamLine = (rawLine: string) => {
        const trimmed = rawLine.trim();
        if (!trimmed) return null;

        let event: {
          type?: string;
          cueCount?: number;
          totalBatches?: number;
          currentBatch?: number;
          error?: string;
          srt?: string;
          usage?: {
            model?: string;
            promptTokens?: number;
            completionTokens?: number;
            totalTokens?: number;
            cost?: number;
          };
        };
        try {
          event = JSON.parse(trimmed);
        } catch {
          throw new Error("Received malformed response from server.");
        }

        if (event.type === "parsed") {
          setFeedback({
            type: "info",
            text: `Parsed ${event.cueCount} cues · ${event.totalBatches} ${
              event.totalBatches === 1 ? "batch" : "batches"
            }`,
          });
        } else if (event.type === "batch") {
          const pct = Math.round(
            ((event.currentBatch ?? 0) / (event.totalBatches || 1)) * 100
          );
          setFeedback({
            type: "info",
            text: `Translating batch ${event.currentBatch} of ${event.totalBatches} (${pct}%)...`,
          });
        } else if (event.type === "error") {
          throw new Error(event.error || "Translation failed.");
        } else if (event.type === "done") {
          return {
            srt: event.srt ?? "",
            usage: event.usage ?? null,
          };
        }

        return null;
      };

      while (true) {
        const { done, value } = await reader.read();
        if (value) {
          buffer += decoder.decode(value, { stream: true });
        }
        if (done) {
          buffer += decoder.decode();
        }

        const lines = buffer.split("\n");
        buffer = done ? "" : (lines.pop() ?? "");

        for (const line of lines) {
          const result = processStreamLine(line);
          if (result) {
            translatedSrt = result.srt;
            finalUsage = result.usage;
          }
        }

        if (done) break;
      }

      if (!translatedSrt) {
        throw new Error("No translation returned from server.");
      }

      const blob = new Blob([translatedSrt], {
        type: "text/plain;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const baseName = selectedFile.name.replace(/\.srt$/i, "");
      a.href = url;
      a.download = `${baseName}.si.srt`;
      a.click();
      URL.revokeObjectURL(url);

      if (finalUsage) {
        const numericCost = Number(finalUsage.cost);
        setUsage({
          model: finalUsage.model || "deepseek/deepseek-v4.1-flash",
          promptTokens: finalUsage.promptTokens ?? 0,
          completionTokens: finalUsage.completionTokens ?? 0,
          totalTokens: finalUsage.totalTokens ?? 0,
          cost: Number.isFinite(numericCost)
            ? `$${numericCost.toFixed(4)}`
            : "-",
        });
      }

      window.dispatchEvent(new Event("subsin-usage-updated"));
      setFeedback({
        type: "success",
        text: `Translated and downloaded ${baseName}.si.srt`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error ? err.message : "Failed to translate subtitle.",
      });
    } finally {
      setIsTranslating(false);
    }
  };

  useEffect(() => {
    if (!adModalOpen) return;
    const timer = window.setTimeout(() => {
      if (adCountdown <= 1) {
        setAdModalOpen(false);
        void handleTranslate();
      } else {
        setAdCountdown((prev) => prev - 1);
      }
    }, 1000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adModalOpen, adCountdown]);

  return (
    <>
      <MatrixBackground />

      {/* Header Card (Liquid Glass) */}
      <header className="relative z-10 max-w-2xl mx-auto w-full safe-x safe-top">
        <LiquidGlassCard hoverScale={false} className="rounded-2xl px-4 py-2 sm:px-5 sm:py-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="nav-bar__title text-lg sm:text-xl font-bold tracking-tight leading-tight">
                SubSin
              </h1>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <HeaderAuth />
            </div>
          </div>
        </LiquidGlassCard>
      </header>

      <main className="page relative z-10 max-w-2xl mx-auto w-full flex-1 flex flex-col safe-x py-2 space-y-2.5">
        <input
          ref={fileInputRef}
          type="file"
          accept=".srt"
          className="hidden"
          onChange={handleFileChange}
        />

        {/* 1. Upload SRT File Card (Apple Design + Liquid Glass) */}
        <section aria-labelledby="source-heading">
          <LiquidGlassCard
            hoverScale={false}
            onDragOver={(e) => {
              e.preventDefault();
              if (isAuthenticated) setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`p-3.5 sm:p-4 transition-shadow duration-200 ${isDragging
              ? "ring-2 ring-[#007AFF] dark:ring-[#0A84FF]"
              : ""
              }`}
          >
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2
                  id="source-heading"
                  className="group__label text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73] dark:text-[#98989D]"
                >
                  1. Upload SRT File
                </h2>
              </div>

              {/* Interactive Dropzone: 1:1 spring feedback & instant pointer-down */}
              <motion.div
                id="selected-file-box"
                role="button"
                tabIndex={0}
                onClick={handleBrowseClick}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleBrowseClick();
                  }
                }}
                animate={
                  prefersReducedMotion
                    ? undefined
                    : { scale: isDragging ? 1.015 : 1 }
                }
                whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0.12 }
                    : { type: "spring", bounce: 0, duration: 0.28 }
                }
                className={`cursor-pointer rounded-xl px-3 sm:px-4 py-2.5 flex items-center gap-3 border transition-colors ${isDragging
                  ? "bg-[#007AFF]/10 dark:bg-[#0A84FF]/15 border-[#007AFF]/45 dark:border-[#0A84FF]/55"
                  : "bg-black/[0.03] dark:bg-white/[0.06] border-black/[0.06] dark:border-white/[0.08] hover:bg-black/[0.05] dark:hover:bg-white/[0.09]"
                  }`}
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={
                      isAuthLoading
                        ? "checking"
                        : !isAuthenticated
                          ? "locked"
                          : selectedFile
                            ? "loaded"
                            : "empty"
                    }
                    initial={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, scale: 0.9 }
                    }
                    animate={{ opacity: 1, scale: 1 }}
                    exit={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, scale: 0.9 }
                    }
                    transition={
                      prefersReducedMotion
                        ? { duration: 0.12 }
                        : { type: "spring", bounce: 0, duration: 0.25 }
                    }
                    className={`w-10 h-10 rounded-xl inline-flex items-center justify-center ${
                      isAuthLoading
                        ? "bg-[#767680]/12 dark:bg-[#767680]/28 text-[#6E6E73] dark:text-[#98989D]"
                        : !isAuthenticated
                          ? "bg-[#FF9500]/12 dark:bg-[#FF9F0A]/20 text-[#CC7700] dark:text-[#FF9F0A]"
                          : selectedFile
                            ? "bg-[#007AFF]/14 dark:bg-[#0A84FF]/22 text-[#007AFF] dark:text-[#0A84FF]"
                            : "bg-[#767680]/12 dark:bg-[#767680]/28 text-[#6E6E73] dark:text-[#98989D]"
                    }`}
                  >
                    {isAuthLoading ? (
                      <Captions className="w-5 h-5" />
                    ) : !isAuthenticated ? (
                      <Lock className="w-5 h-5" />
                    ) : selectedFile ? (
                      <Film className="w-5 h-5" />
                    ) : (
                      <Captions className="w-5 h-5" />
                    )}
                  </motion.span>
                </AnimatePresence>

                <div className="min-w-0 flex-1 space-y-0.5 text-left">
                  <div
                    id="selected-file-name"
                    className="text-[15px] font-semibold tracking-tight truncate"
                  >
                    {isAuthLoading
                      ? "Checking Session..."
                      : !isAuthenticated
                        ? "Sign In Required"
                        : selectedFile
                          ? selectedFile.name
                          : "No SRT File Uploaded"}
                  </div>
                  <div
                    id="selected-file-path"
                    className="text-xs text-[#6E6E73] dark:text-[#98989D] truncate"
                  >
                    {isAuthLoading
                      ? "Verifying your account"
                      : !isAuthenticated
                        ? "Please sign in to upload and translate .srt files"
                        : selectedFile
                          ? `${(selectedFile.size / 1024).toFixed(1)} KB · Ready to translate`
                          : "Drop your .srt file here or click to browse"}
                  </div>
                </div>
              </motion.div>

              <motion.button
                id="browse-btn"
                type="button"
                disabled={isAuthLoading}
                onClick={handleBrowseClick}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.975 }}
                transition={{ type: "spring", bounce: 0, duration: 0.2 }}
                className="btn btn--primary min-h-[40px] w-full rounded-xl font-semibold text-sm tracking-tight inline-flex items-center justify-center gap-2"
              >
                {isAuthLoading ? (
                  <span id="browse-btn-label">Loading...</span>
                ) : !isAuthenticated ? (
                  <>
                    <Lock className="w-[18px] h-[18px]" />
                    <span id="browse-btn-label">Sign In to Upload SRT</span>
                  </>
                ) : (
                  <>
                    <FolderOpen className="w-[18px] h-[18px]" />
                    <span id="browse-btn-label">
                      {selectedFile
                        ? "Upload Another SRT File"
                        : "Upload SRT File"}
                    </span>
                  </>
                )}
              </motion.button>

              <p className="text-[11px] text-[#6E6E73] dark:text-[#98989D] text-center">
                Drop any .SRT. Get natural Sinhala subtitles in seconds — zero
                sync drift.
              </p>
            </div>
          </LiquidGlassCard>
        </section>

        {/* Inline Status / Error Feedback */}
        {feedback && (
          <div
            id="feedback-banner"
            className={`feedback rounded-xl px-4 py-3 text-sm flex items-center gap-2.5 ${feedback.type === "error"
              ? "feedback--error"
              : feedback.type === "success"
                ? "feedback--success"
                : "feedback--info"
              }`}
            role="status"
            aria-live="polite"
          >
            {isTranslating && feedback.type === "info" && (
              <span
                className="relative inline-block w-4 h-4 shrink-0"
                aria-hidden="true"
              >
                {Array.from({ length: 8 }).map((_, i) => (
                  <span
                    key={i}
                    className="absolute left-1/2 top-0 w-[1.5px] h-[4.5px] -ml-[0.75px] rounded-full bg-current origin-[50%_8px]"
                    style={{
                      transform: `rotate(${i * 45}deg)`,
                      animation: `apple-spinner-fade 0.8s linear infinite`,
                      animationDelay: `${-(8 - i) * 0.1}s`,
                    }}
                  />
                ))}
              </span>
            )}
            <span className="feedback__text">{feedback.text}</span>
          </div>
        )}

        {/* Translate Card */}
        {selectedFile && (
          <section aria-label="Translate subtitles">
            <LiquidGlassCard className="p-4 sm:p-5">
              <div id="panel-translate" className="space-y-3">
                <div className="text-xs text-[#6E6E73] dark:text-[#98989D]">
                  <p>
                    Translates into <strong>Sinhala (.si.srt)</strong>
                  </p>
                </div>

                <button
                  id="translate-btn"
                  type="button"
                  disabled={!selectedFile || isTranslating}
                  onClick={handleTranslateClick}
                  className="apple-press btn btn--primary btn--full min-h-[44px] w-full rounded-[10px] font-semibold text-[15px] inline-flex items-center justify-center gap-2"
                >
                  <Languages className="w-[18px] h-[18px]" />
                  <span>
                    {isTranslating
                      ? "Translating..."
                      : adClicks > 0
                        ? `Translate & Download .srt (${adClicks}/3)`
                        : "Translate & Download .srt"}
                  </span>
                </button>

                {usage && (
                  <motion.div
                    id="usage-summary"
                    initial={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, y: 6 }
                    }
                    animate={{ opacity: 1, y: 0 }}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0.15 }
                        : { type: "spring", bounce: 0, duration: 0.3 }
                    }
                    className="rounded-2xl bg-black/[0.03] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.08] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums"
                  >
                    <div className="flex items-center min-w-0">
                      <span className="font-semibold tracking-tight text-[#1D1D1F] dark:text-white whitespace-nowrap">
                        Last Translation
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-[#767680]/10 dark:bg-[#767680]/22 px-2.5 py-1 inline-flex items-center gap-1">
                        <span className="text-[#6E6E73] dark:text-[#98989D]">
                          Prompt
                        </span>
                        <span className="font-semibold text-[#1D1D1F] dark:text-white">
                          {usage.promptTokens}
                        </span>
                      </span>
                      <span className="rounded-full bg-[#767680]/10 dark:bg-[#767680]/22 px-2.5 py-1 inline-flex items-center gap-1">
                        <span className="text-[#6E6E73] dark:text-[#98989D]">
                          Output
                        </span>
                        <span className="font-semibold text-[#1D1D1F] dark:text-white">
                          {usage.completionTokens}
                        </span>
                      </span>
                      <span className="rounded-full bg-[#767680]/10 dark:bg-[#767680]/22 px-2.5 py-1 inline-flex items-center gap-1">
                        <span className="text-[#6E6E73] dark:text-[#98989D]">
                          Total
                        </span>
                        <span className="font-semibold text-[#1D1D1F] dark:text-white">
                          {usage.totalTokens}
                        </span>
                      </span>
                      <span className="rounded-full bg-[#007AFF]/12 dark:bg-[#0A84FF]/20 text-[#007AFF] dark:text-[#0A84FF] px-2.5 py-1 inline-flex items-center gap-1 font-semibold">
                        <span>Cost</span>
                        <span>{usage.cost}</span>
                      </span>
                    </div>
                  </motion.div>
                )}
              </div>
            </LiquidGlassCard>
          </section>
        )}

        {!selectedFile && (
          <>
            {/* 3. How It Works Card */}
        <section aria-labelledby="how-it-works-heading">
          <LiquidGlassCard hoverScale={false} className="p-3 sm:p-3.5">
            <div className="flex flex-col gap-2">
              <h2
                id="how-it-works-heading"
                className="group__label text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73] dark:text-[#98989D]"
              >
                3. How It Works
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <motion.div
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                  transition={{ type: "spring", bounce: 0, duration: 0.25 }}
                  className="rounded-xl px-3 py-2.5 flex items-center gap-2.5 border border-black/[0.06] dark:border-white/[0.09] bg-white/55 dark:bg-white/[0.06] hover:bg-white/75 dark:hover:bg-white/[0.09] shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-colors"
                >
                  <span className="w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0 bg-[#007AFF]/12 dark:bg-[#0A84FF]/20 text-[#007AFF] dark:text-[#0A84FF]">
                    <Upload className="w-4 h-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-semibold tabular-nums px-1.5 py-0.5 rounded-full bg-[#007AFF]/10 dark:bg-[#0A84FF]/18 text-[#007AFF] dark:text-[#0A84FF]">
                        1
                      </span>
                      <span className="text-xs font-semibold tracking-[-0.01em] text-[#1D1D1F] dark:text-white truncate">
                        Upload .srt
                      </span>
                    </div>
                    <div className="text-[11px] leading-snug text-[#6E6E73] dark:text-[#98989D] truncate mt-0.5">
                      Drop or browse file
                    </div>
                  </div>
                </motion.div>

                <motion.div
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                  transition={{ type: "spring", bounce: 0, duration: 0.25 }}
                  className="rounded-xl px-3 py-2.5 flex items-center gap-2.5 border border-black/[0.06] dark:border-white/[0.09] bg-white/55 dark:bg-white/[0.06] hover:bg-white/75 dark:hover:bg-white/[0.09] shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-colors"
                >
                  <span className="w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0 bg-[#5856D6]/12 dark:bg-[#5E5CE6]/22 text-[#5856D6] dark:text-[#7D7AFF]">
                    <Languages className="w-4 h-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-semibold tabular-nums px-1.5 py-0.5 rounded-full bg-[#5856D6]/10 dark:bg-[#5E5CE6]/20 text-[#5856D6] dark:text-[#7D7AFF]">
                        2
                      </span>
                      <span className="text-xs font-semibold tracking-[-0.01em] text-[#1D1D1F] dark:text-white truncate">
                        AI Translate
                      </span>
                    </div>
                    <div className="text-[11px] leading-snug text-[#6E6E73] dark:text-[#98989D] truncate mt-0.5">
                      Natural Sinhala cues
                    </div>
                  </div>
                </motion.div>

                <motion.div
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                  transition={{ type: "spring", bounce: 0, duration: 0.25 }}
                  className="rounded-xl px-3 py-2.5 flex items-center gap-2.5 border border-black/[0.06] dark:border-white/[0.09] bg-white/55 dark:bg-white/[0.06] hover:bg-white/75 dark:hover:bg-white/[0.09] shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-colors"
                >
                  <span className="w-8 h-8 rounded-lg inline-flex items-center justify-center shrink-0 bg-[#34C759]/14 dark:bg-[#30D158]/20 text-[#1B7F37] dark:text-[#30D158]">
                    <Download className="w-4 h-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-semibold tabular-nums px-1.5 py-0.5 rounded-full bg-[#34C759]/12 dark:bg-[#30D158]/18 text-[#1B7F37] dark:text-[#30D158]">
                        3
                      </span>
                      <span className="text-xs font-semibold tracking-[-0.01em] text-[#1D1D1F] dark:text-white truncate">
                        Download
                      </span>
                    </div>
                    <div className="text-[11px] leading-snug text-[#6E6E73] dark:text-[#98989D] truncate mt-0.5">
                      Ready UTF-8 .si.srt
                    </div>
                  </div>
                </motion.div>
              </div>
            </div>
          </LiquidGlassCard>
        </section>

        {/* 4. FAQ Card */}
        <section aria-labelledby="faq-heading">
          <LiquidGlassCard hoverScale={false} className="p-3.5 sm:p-4">
            <div className="flex flex-col gap-2.5">
              <h2
                id="faq-heading"
                className="group__label text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73] dark:text-[#98989D]"
              >
                4. FAQ
              </h2>

              <div className="flex flex-col gap-2">
                {FAQ_ITEMS.map((item, idx) => {
                  const isOpen = openFaqIndex === idx;
                  return (
                    <div
                      key={item.q}
                      className={`rounded-xl border overflow-hidden transition-colors duration-200 ${
                        isOpen
                          ? "border-[#007AFF]/25 dark:border-[#0A84FF]/30 bg-white/65 dark:bg-white/[0.08] shadow-[0_2px_12px_rgba(0,0,0,0.04)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.22)]"
                          : "border-black/[0.06] dark:border-white/[0.08] bg-black/[0.03] dark:bg-white/[0.06] hover:bg-black/[0.045] dark:hover:bg-white/[0.08]"
                      }`}
                    >
                      <motion.button
                        type="button"
                        onClick={() =>
                          setOpenFaqIndex(isOpen ? null : idx)
                        }
                        aria-expanded={isOpen}
                        whileTap={
                          prefersReducedMotion ? undefined : { scale: 0.99 }
                        }
                        transition={{ duration: 0.1 }}
                        className="w-full px-3 sm:px-4 py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer select-none"
                      >
                        <span className="text-xs sm:text-[13.5px] font-semibold tracking-[-0.01em] text-[#1D1D1F] dark:text-white leading-snug">
                          {item.q}
                        </span>
                        <motion.span
                          animate={{ rotate: isOpen ? 180 : 0 }}
                          transition={
                            prefersReducedMotion
                              ? { duration: 0.15 }
                              : { type: "spring", bounce: 0, duration: 0.34 }
                          }
                          className={`w-6 h-6 rounded-full inline-flex items-center justify-center shrink-0 transition-colors ${
                            isOpen
                              ? "bg-[#007AFF]/12 dark:bg-[#0A84FF]/20 text-[#007AFF] dark:text-[#0A84FF]"
                              : "text-[#6E6E73] dark:text-[#98989D]"
                          }`}
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </motion.span>
                      </motion.button>
                      <AnimatePresence initial={false}>
                        {isOpen && (
                          <motion.div
                            initial={
                              prefersReducedMotion
                                ? { opacity: 0 }
                                : { height: 0, opacity: 0 }
                            }
                            animate={
                              prefersReducedMotion
                                ? { opacity: 1 }
                                : { height: "auto", opacity: 1 }
                            }
                            exit={
                              prefersReducedMotion
                                ? { opacity: 0 }
                                : { height: 0, opacity: 0 }
                            }
                            transition={
                              prefersReducedMotion
                                ? { duration: 0.16 }
                                : { type: "spring", bounce: 0, duration: 0.34 }
                            }
                            className="overflow-hidden"
                          >
                            <motion.div
                              initial={
                                prefersReducedMotion
                                  ? { opacity: 0 }
                                  : { opacity: 0, y: -4, filter: "blur(4px)" }
                              }
                              animate={
                                prefersReducedMotion
                                  ? { opacity: 1 }
                                  : { opacity: 1, y: 0, filter: "blur(0px)" }
                              }
                              exit={
                                prefersReducedMotion
                                  ? { opacity: 0 }
                                  : { opacity: 0, y: -3, filter: "blur(3px)" }
                              }
                              transition={
                                prefersReducedMotion
                                  ? { duration: 0.15 }
                                  : { type: "spring", bounce: 0, duration: 0.3 }
                              }
                              className="mx-3 sm:mx-4 mb-3 pt-2.5 border-t border-black/[0.06] dark:border-white/[0.08] flex items-stretch gap-2.5"
                            >
                              <span
                                className="w-0.5 rounded-full bg-[#007AFF]/70 dark:bg-[#0A84FF]/80 shrink-0"
                                aria-hidden="true"
                              />
                              <p className="text-[12.5px] sm:text-[13px] leading-[1.55] tracking-[0.005em] text-[#3A3A3C] dark:text-[#D1D1D6]">
                                {item.a}
                              </p>
                            </motion.div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </div>
            </div>
          </LiquidGlassCard>
        </section>
          </>
        )}
      </main>

      <AnimatePresence>
        {adModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 4 }}
              transition={{ type: "spring", bounce: 0, duration: 0.25 }}
              className="w-full max-w-sm rounded-2xl border border-black/[0.08] dark:border-white/[0.14] bg-white/95 dark:bg-[#1C1C1E]/95 p-6 shadow-2xl text-center space-y-4"
            >
              <div className="mx-auto w-12 h-12 rounded-full bg-[#007AFF]/12 dark:bg-[#0A84FF]/20 text-[#007AFF] dark:text-[#0A84FF] flex items-center justify-center text-lg font-bold">
                {adCountdown}s
              </div>

              <div className="space-y-1">
                <h2 className="text-base font-semibold tracking-tight text-[#1D1D1F] dark:text-white">
                  Unlocking Free Translation
                </h2>
                <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">
                  Please wait {adCountdown}s while the sponsor ad opens. Your
                  translation will start automatically.
                </p>
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <a
                  href={AD_DIRECT_LINK}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="apple-press w-full min-h-[40px] rounded-[10px] bg-[#007AFF] dark:bg-[#0A84FF] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <span>Open Sponsor Ad</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setAdModalOpen(false)}
                  className="w-full min-h-[36px] rounded-[10px] text-xs font-medium text-[#6E6E73] dark:text-[#98989D] hover:text-[#1D1D1F] dark:hover:text-white transition-colors"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <footer className="relative z-10 max-w-2xl mx-auto w-full safe-x safe-bottom">
        <hr
          className="w-full mb-3"
          style={{
            height: "1px",
            border: "none",
            backgroundColor: "var(--color-separator)",
          }}
        />
        <div className="pb-1 flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs text-[#6E6E73] dark:text-[#98989D]">
          <span className="font-medium tracking-tight">
            SubSin &copy; 2026
          </span>
          <div className="flex items-center gap-3">
            <a
              href="https://github.com/c8rtoffe/SubKit"
              target="_blank"
              rel="noopener noreferrer"
              className="apple-press font-medium hover:text-[#1D1D1F] dark:hover:text-white transition-colors"
            >
              GitHub
            </a>
            <Link
              href="/about"
              className="apple-press font-medium hover:text-[#1D1D1F] dark:hover:text-white transition-colors"
            >
              About Us
            </Link>
          </div>
        </div>
      </footer>
    </>
  );
}
