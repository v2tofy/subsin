"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { supabase } from "@/lib/supabase";

export default function HeaderAuth() {
  const [userEmail, setUserEmail] = useState<string | null | undefined>(
    undefined
  );

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setUserEmail(data.session?.user?.email ?? null);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserEmail(session?.user?.email ?? null);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setUserEmail(null);
  };

  if (userEmail === undefined) {
    return (
      <span
        className="inline-block w-[70px] h-[34px] rounded-full bg-[#767680]/12 dark:bg-[#767680]/25 animate-pulse"
        aria-hidden="true"
      />
    );
  }

  if (userEmail) {
    return (
      <button
        type="button"
        onClick={handleSignOut}
        aria-label={`Sign Out (${userEmail})`}
        title={`Sign Out (${userEmail})`}
        className="apple-press w-8 h-8 rounded-full bg-[#767680]/15 dark:bg-[#767680]/30 text-[#FF3B30] dark:text-[#FF453A] inline-flex items-center justify-center cursor-pointer"
      >
        <LogOut className="w-4 h-4" />
      </button>
    );
  }

  return (
    <Link
      href="/login"
      className="apple-press inline-flex items-center justify-center min-h-[34px] px-4 py-1.5 rounded-full text-xs sm:text-sm font-semibold bg-[#007AFF] dark:bg-[#0A84FF] text-white hover:opacity-90 transition-opacity"
    >
      Login
    </Link>
  );
}
