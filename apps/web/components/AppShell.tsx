"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  const isHome = pathname === "/";

  return (
    <div className="min-h-screen bg-[#fcfcfd] flex flex-col text-slate-900 font-sans antialiased selection:bg-slate-200">
      {/* Top Header Navigation Bar */}
      <header className="h-16 border-b border-slate-200/80 bg-white sticky top-0 z-30 px-6 flex items-center justify-between shadow-2xs">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="size-8 rounded-xl bg-slate-900 flex items-center justify-center text-white shadow-xs group-hover:scale-105 transition-transform">
              <Activity className="size-4 stroke-[2.5]" />
            </div>
            <div className="flex flex-col">
              <span className="font-extrabold text-base text-slate-900 tracking-tight leading-none">
                Clarity QA
              </span>
              <span className="text-[10px] font-bold text-slate-400 tracking-wider uppercase mt-1">
                Automated Diagnostics
              </span>
            </div>
          </Link>

          <div className="h-5 w-px bg-slate-200 hidden sm:block" />

          {/* Nav Links */}
          <nav className="flex items-center gap-1">
            <Link
              href="/"
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                isHome
                  ? "bg-slate-900 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
              }`}
            >
              Projects Overview
            </Link>
          </nav>
        </div>

        {/* Header Right Status Badges */}
        <div className="flex items-center gap-3">
          <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/80 text-xs font-semibold">
            <ShieldCheck className="size-3.5 text-emerald-600" />
            <span>Automated Ingestion Active</span>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200/80 text-xs font-semibold">
            <Sparkles className="size-3.5 text-amber-500" />
            <span>AI Diagnostic Pipeline</span>
          </div>
        </div>
      </header>

      {/* Main Content Body */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-6 md:p-8">{children}</main>
    </div>
  );
}
