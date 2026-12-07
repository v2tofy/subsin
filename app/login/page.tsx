"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Lock, LogIn, Mail, UserPlus } from "lucide-react";
import MatrixBackground from "@/components/MatrixBackground";
import { LiquidGlassCard } from "@/components/LiquidGlass";
import { supabase } from "@/lib/supabase";

type AuthMode = "signin" | "register";

export default function LoginPage() {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();

  const [mode, setMode] = useState<AuthMode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

  const handleModeChange = (nextMode: AuthMode) => {
    setMode(nextMode);
    setFeedback(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setIsSubmitting(true);

    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) {
          setFeedback({ type: "error", text: error.message });
          return;
        }
        router.push("/");
        router.refresh();
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (error) {
          setFeedback({ type: "error", text: error.message });
          return;
        }
        if (data.session) {
          router.push("/");
          router.refresh();
        } else {
          setFeedback({
            type: "success",
            text: "Account created! Check your email to confirm your account, then sign in.",
          });
        }
      }
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Authentication failed.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setFeedback(null);
    setIsGoogleLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: window.location.origin,
        },
      });
      if (error) {
        setFeedback({ type: "error", text: error.message });
        setIsGoogleLoading(false);
      }
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error ? err.message : "Failed to connect Google.",
      });
      setIsGoogleLoading(false);
    }
  };

  const spring = prefersReducedMotion
    ? { duration: 0.15 }
    : { type: "spring" as const, bounce: 0, duration: 0.32 };

  return (
    <>
      <MatrixBackground />

      <main className="page relative z-10 max-w-md mx-auto w-full flex-1 flex flex-col justify-center safe-x safe-top safe-bottom py-6">
        <section aria-labelledby="login-heading">
          <LiquidGlassCard hoverScale={false} className="p-5 sm:p-6">
            <div className="space-y-4">
              {/* Optical Header */}
              <div className="space-y-0.5">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={mode}
                    initial={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, y: -3, filter: "blur(3px)" }
                    }
                    animate={
                      prefersReducedMotion
                        ? { opacity: 1 }
                        : { opacity: 1, y: 0, filter: "blur(0px)" }
                    }
                    exit={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, y: 3, filter: "blur(3px)" }
                    }
                    transition={spring}
                  >
                    <h2
                      id="login-heading"
                      className="text-xl font-bold tracking-[-0.02em] leading-tight text-[#1D1D1F] dark:text-white"
                    >
                      {mode === "signin" ? "Sign In" : "Create Account"}
                    </h2>
                    <p className="text-[13px] leading-[1.45] text-[#6E6E73] dark:text-[#98989D] mt-0.5">
                      {mode === "signin"
                        ? "Welcome back to SubSin."
                        : "Register to continue with SubSin."}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Apple Fluid Segmented Control (shared spring pill) */}
              <div
                className="relative grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#767680]/12 dark:bg-[#767680]/25"
                role="tablist"
              >
                {(
                  [
                    { id: "signin", label: "Sign In" },
                    { id: "register", label: "Register" },
                  ] as const
                ).map((tab) => {
                  const active = mode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => handleModeChange(tab.id)}
                      className={`relative z-10 min-h-[38px] rounded-[9px] text-[13.5px] font-semibold tracking-[-0.01em] transition-colors cursor-pointer select-none ${
                        active
                          ? "text-[#1D1D1F] dark:text-white"
                          : "text-[#6E6E73] dark:text-[#98989D] hover:text-[#1D1D1F] dark:hover:text-white"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="auth-segment-pill"
                          transition={spring}
                          className="absolute inset-0 -z-10 rounded-[9px] bg-white dark:bg-[#2C2C2E] shadow-[0_1px_4px_rgba(0,0,0,0.12),inset_0_1px_0_rgba(255,255,255,0.75)] dark:shadow-[0_1px_4px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)]"
                        />
                      )}
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* Feedback Banner */}
              <AnimatePresence initial={false}>
                {feedback && (
                  <motion.div
                    initial={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, height: 0, filter: "blur(4px)" }
                    }
                    animate={
                      prefersReducedMotion
                        ? { opacity: 1 }
                        : { opacity: 1, height: "auto", filter: "blur(0px)" }
                    }
                    exit={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, height: 0, filter: "blur(3px)" }
                    }
                    transition={spring}
                    className="overflow-hidden"
                  >
                    <div
                      className={`feedback ${
                        feedback.type === "success"
                          ? "feedback--success"
                          : "feedback--error"
                      } rounded-xl px-3.5 py-2.5 text-xs leading-relaxed`}
                      role="status"
                      aria-live="polite"
                    >
                      <span className="feedback__text">{feedback.text}</span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Auth Form */}
              <form onSubmit={handleSubmit} className="space-y-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="login-email"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73] dark:text-[#98989D]"
                  >
                    Email
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6E6E73] dark:text-[#98989D]" />
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="select-field w-full min-h-[44px] pl-9 pr-3 rounded-xl text-base sm:text-sm bg-white/60 dark:bg-white/[0.06] shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="login-password"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73] dark:text-[#98989D]"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6E6E73] dark:text-[#98989D]" />
                    <input
                      id="login-password"
                      type="password"
                      autoComplete={
                        mode === "signin" ? "current-password" : "new-password"
                      }
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="select-field w-full min-h-[44px] pl-9 pr-3 rounded-xl text-base sm:text-sm bg-white/60 dark:bg-white/[0.06] shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                    />
                  </div>
                </div>

                <motion.button
                  type="submit"
                  disabled={isSubmitting || isGoogleLoading}
                  whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                  transition={{ type: "spring", bounce: 0, duration: 0.2 }}
                  className="btn btn--primary min-h-[44px] w-full rounded-[11px] font-semibold text-[15px] tracking-[-0.01em] inline-flex items-center justify-center gap-2 mt-1"
                >
                  {mode === "signin" ? (
                    <>
                      <LogIn className="w-4 h-4" />
                      <span>{isSubmitting ? "Signing In..." : "Sign In"}</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-4 h-4" />
                      <span>
                        {isSubmitting ? "Creating Account..." : "Register"}
                      </span>
                    </>
                  )}
                </motion.button>
              </form>

              <div className="relative flex items-center py-0.5">
                <div className="flex-grow border-t border-black/[0.08] dark:border-white/[0.12]" />
                <span className="shrink mx-3 text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73] dark:text-[#98989D]">
                  or
                </span>
                <div className="flex-grow border-t border-black/[0.08] dark:border-white/[0.12]" />
              </div>

              <motion.button
                type="button"
                disabled={isSubmitting || isGoogleLoading}
                onClick={handleGoogleSignIn}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                transition={{ type: "spring", bounce: 0, duration: 0.2 }}
                className="apple-press min-h-[44px] w-full rounded-[11px] border border-black/[0.08] dark:border-white/[0.14] bg-white/75 dark:bg-white/[0.08] hover:bg-white dark:hover:bg-white/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] font-semibold text-[14px] tracking-[-0.01em] text-[#1D1D1F] dark:text-white inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-50"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.3 0 6.08-1.09 8.105-2.96l-3.88-3.05c-1.08.73-2.46 1.16-4.225 1.16-3.25 0-6-2.19-6.985-5.14H1.01v3.14C3.055 21.22 7.205 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.015 14.01A7.18 7.18 0 0 1 4.63 12c0-.7.13-1.38.385-2.01V6.85H1.01A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.01 5.15l4.005-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.85c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.075 1.19 15.295 0 12 0 7.205 0 3.055 2.78 1.01 6.85l4.005 3.14C6 7.04 8.75 4.85 12 4.85Z"
                  />
                </svg>
                <span>
                  {isGoogleLoading
                    ? "Connecting Google..."
                    : "Continue with Google"}
                </span>
              </motion.button>
            </div>
          </LiquidGlassCard>
        </section>
      </main>
    </>
  );
}
