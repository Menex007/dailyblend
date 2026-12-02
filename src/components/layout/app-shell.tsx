"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import {
  Activity,
  BarChart3,
  Clock,
  Compass,
  Flame,
  Layers,
  LayoutDashboard,
  Menu,
  PackagePlus,
  Radar,
  Settings,
  Sparkles,
  Tag,
  TrendingUp,
  Video,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

gsap.registerPlugin(useGSAP);

const NAV_ITEMS = [
  { href: "/overview", label: "Overview", icon: LayoutDashboard },
  { href: "/tara-trends", label: "Tara Trends", icon: Sparkles, accent: "text-rose-600" },
  { href: "/daily-blendd", label: "Daily Blendd", icon: Layers, accent: "text-emerald-600" },
  { href: "/top-products", label: "Top Products", icon: Flame },
  { href: "/rising-products", label: "Rising Products", icon: TrendingUp },
  { href: "/new-discoveries", label: "New Discoveries", icon: Compass },
  { href: "/sources", label: "Marketplace Sources", icon: Activity },
  { href: "/price-tracker", label: "Price Tracker", icon: Tag },
  { href: "/promotion-queue", label: "Promotion Queue", icon: Video },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

interface AppShellProps {
  mode: "supabase_live" | "local_live" | "demo_sandbox";
  demoSandboxAllowed: boolean;
  lastUpdatedLabel: string;
  children: React.ReactNode;
}

export function AppShell({
  mode,
  demoSandboxAllowed,
  lastUpdatedLabel,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [togglingDemo, setTogglingDemo] = useState(false);
  const shellRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(".gsap-kpi", {
          y: 12,
          autoAlpha: 0,
          duration: 0.42,
          stagger: 0.05,
          ease: "power2.out",
          clearProps: "transform,opacity,visibility",
        });
        gsap.from(".gsap-reveal", {
          y: 10,
          autoAlpha: 0,
          duration: 0.45,
          stagger: 0.06,
          ease: "power2.out",
          clearProps: "transform,opacity,visibility",
        });
      });
      return () => mm.revert();
    },
    { scope: shellRef, dependencies: [pathname], revertOnUpdate: true },
  );

  async function handleToggleDemo(nextDemo: boolean) {
    setTogglingDemo(true);
    try {
      await fetch("/api/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ demoEnabled: nextDemo }),
      });
      router.refresh();
    } finally {
      setTogglingDemo(false);
    }
  }

  return (
    <div ref={shellRef} className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 bg-white">
        <div className="flex items-center gap-2.5 px-5 h-16 border-b border-slate-200">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
            <Radar className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight text-slate-900">Trend Radar</p>
            <p className="text-[11px] text-slate-500">Daily Blendd × Tara Trends</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                )}
              >
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0",
                    active ? "text-white" : ("accent" in item ? item.accent : "text-slate-400"),
                  )}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-3 space-y-2">
          <Link
            href="/sources"
            className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <PackagePlus className="h-3.5 w-3.5" />
            Import CSV / Add Product
          </Link>
        </div>
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] bg-white h-full flex flex-col border-r border-slate-200">
            <div className="flex items-center justify-between px-4 h-14 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Radar className="h-5 w-5 text-slate-900" />
                <span className="text-sm font-bold">Trend Radar</span>
              </div>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium",
                      active ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100",
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
          <div className="flex items-center justify-between gap-2 px-4 sm:px-6 h-16">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <button
                type="button"
                aria-label="Open navigation menu"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 shrink-0"
              >
                <Menu className="h-4 w-4" />
              </button>

              {mode === "demo_sandbox" ? (
                <Badge variant="demo" data-testid="demo-mode-badge" className="truncate max-w-[160px] md:max-w-none">
                  <span className="md:hidden">DEMO SANDBOX</span>
                  <span className="hidden md:inline">
                    DEMO SANDBOX — Synthetic Development Data (Isolated From Live)
                  </span>
                </Badge>
              ) : mode === "supabase_live" ? (
                <Badge variant="success" data-testid="live-mode-badge" className="truncate max-w-[160px] md:max-w-none">
                  <span className="md:hidden">LIVE DB</span>
                  <span className="hidden md:inline">LIVE — Supabase PostgreSQL</span>
                </Badge>
              ) : (
                <Badge variant="priorityB" data-testid="live-mode-badge" className="truncate max-w-[160px] md:max-w-none">
                  <span className="md:hidden">LIVE</span>
                  <span className="hidden md:inline">LIVE SESSION — Authorised Local Imports</span>
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-slate-500">
                <Clock className="h-3.5 w-3.5" />
                Updated {lastUpdatedLabel}
              </span>

              {demoSandboxAllowed && (
                <Button
                  variant="outline"
                  size="sm"
                  className="whitespace-nowrap shrink-0"
                  disabled={togglingDemo}
                  onClick={() => handleToggleDemo(mode !== "demo_sandbox")}
                >
                  {mode === "demo_sandbox" ? "Exit Demo Sandbox" : "Load Demo Sandbox"}
                </Button>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 py-6 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
