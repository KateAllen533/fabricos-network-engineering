import { useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import {
  Activity,
  Bot,
  Boxes,
  Gauge,
  Menu,
  Moon,
  Network,
  Route as RouteIcon,
  ShieldCheck,
  Sparkles,
  Sun,
  UserCog,
  X,
} from "lucide-react";
import { useGetDashboardSummary } from "@workspace/api-client-react";
import { useTheme } from "@/components/theme-provider";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "NOC Overview", code: "01", icon: Gauge },
  { href: "/studio", label: "Design Studio", code: "AI", icon: Sparkles, hero: true },
  { href: "/topology", label: "Mapping Studio", code: "02", icon: Network },
  { href: "/clusters", label: "Clusters & Intent", code: "03", icon: Boxes },
  { href: "/agents", label: "Agent Command", code: "04", icon: Bot },
  { href: "/aiops", label: "AIOps Healing", code: "05", icon: Activity },
  { href: "/enterprise-plan", label: "Enterprise Plan", code: "06", icon: RouteIcon },
  { href: "/profile", label: "Profile & BYO AI", code: "07", icon: UserCog },
];

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <polygon points="12 2 21 7 21 17 12 22 3 17 3 7 12 2" />
          <line x1="12" y1="22" x2="12" y2="12" />
          <line x1="21" y1="7" x2="12" y2="12" />
          <line x1="3" y1="7" x2="12" y2="12" />
        </svg>
      </div>
      <div>
        <div className="font-display text-[16px] font-bold leading-none tracking-tight text-foreground">
          Fabric<span className="text-primary">OS</span>
        </div>
        <div className="mt-1 font-mono text-[9px] uppercase tracking-[0.2em] text-muted-foreground">
          Network Engineering
        </div>
      </div>
    </div>
  );
}

function ThemeSwitch() {
  const { theme, setTheme } = useTheme();
  return (
    <div className="flex items-center rounded-lg border border-border bg-secondary/70 p-0.5 font-mono text-[10px] uppercase tracking-wider">
      <button
        type="button"
        data-testid="button-theme-light"
        onClick={() => setTheme("light")}
        className={cn(
          "flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 transition",
          theme === "light"
            ? "bg-card text-foreground shadow-xs font-semibold"
            : "text-muted-foreground hover:text-foreground",
        )}
      >
        <Sun className="h-3.5 w-3.5" />
        Light
      </button>
      <button
        type="button"
        data-testid="button-theme-dark"
        onClick={() => setTheme("dark")}
        className={cn(
          "flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 transition",
          theme === "dark"
            ? "bg-card text-foreground shadow-xs font-semibold"
            : "text-muted-foreground hover:text-foreground",
        )}
      >
        <Moon className="h-3.5 w-3.5" />
        Dark
      </button>
    </div>
  );
}

function NavList({ onNav }: { onNav?: () => void }) {
  const [loc] = useLocation();
  return (
    <nav className="space-y-0.5">
      {NAV.map((n) => {
        const active = n.href === "/" ? loc === "/" : loc.startsWith(n.href);
        const Icon = n.icon;
        return (
          <Link
            key={n.href}
            href={n.href}
            onClick={onNav}
            data-testid={`link-nav-${n.code}`}
            className={cn(
              "group relative flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors",
              active
                ? "bg-primary/10 text-primary"
                : "text-sidebar-foreground hover:bg-secondary hover:text-foreground",
            )}
          >
            <span
              className={cn(
                "absolute left-0 top-2 bottom-2 w-[2.5px] rounded-full bg-primary transition-opacity",
                active ? "opacity-100" : "opacity-0",
              )}
            />
            <Icon className={cn("h-4 w-4 shrink-0", active ? "text-primary" : "text-muted-foreground group-hover:text-foreground")} />
            <span className="flex-1">{n.label}</span>
            <span
              className={cn(
                "font-mono text-[9px]",
                n.hero
                  ? "rounded bg-primary/15 px-1.5 py-0.5 font-semibold text-primary"
                  : "text-muted-foreground/70",
              )}
            >
              {n.code}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

function SideStatus() {
  const { data } = useGetDashboardSummary();
  return (
    <div className="rounded-lg border border-border bg-secondary/50 p-3 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
      <div className="flex items-center justify-between">
        <span>Control plane</span>
        <span className="flex items-center gap-1.5 font-semibold text-emerald-600 dark:text-emerald-400">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 pulse-dot" />
          live
        </span>
      </div>
      <div className="mt-2 flex justify-between">
        <span>Autonomy</span>
        <span className="font-semibold text-primary">L{data?.autonomyLevel ?? "-"}</span>
      </div>
      <div className="mt-1 flex justify-between">
        <span>Anomalies</span>
        <span className={cn("font-semibold", data?.activeAnomalies ? "text-destructive" : "text-foreground")}>
          {data?.activeAnomalies ?? "-"}
        </span>
      </div>
      <div className="mt-1 flex justify-between">
        <span>Nodes mapped</span>
        <span className="font-semibold text-foreground">{data?.totalNodes ?? "-"}</span>
      </div>
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const { theme, toggleTheme } = useTheme();
  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-sidebar-border bg-sidebar p-4 lg:flex">
        <Logo />
        <div className="fiber-rule my-4" />
        <NavList />
        <div className="mt-auto space-y-2.5">
          <Link
            href="/profile"
            data-testid="link-profile-badge"
            className="flex items-center gap-2.5 rounded-lg border border-border bg-card px-2.5 py-2 transition hover:border-primary/50"
          >
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/15 font-display text-xs font-bold text-primary">
              KA
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-foreground">Kate Allen</div>
              <div className="flex items-center gap-1 font-mono text-[9px] text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="h-2.5 w-2.5" />
                Signed Code · BYO AI
              </div>
            </div>
          </Link>
          <ThemeSwitch />
          <SideStatus />
        </div>
      </aside>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-sidebar-border bg-sidebar/95 px-4 py-3 backdrop-blur lg:hidden">
        <Logo />
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="button-mobile-theme"
            onClick={toggleTheme}
            className="rounded-md border border-border bg-secondary p-1.5 text-foreground"
            aria-label="Toggle theme"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            type="button"
            data-testid="button-mobile-menu"
            onClick={() => setOpen(!open)}
            className="rounded-md border border-border p-1.5 text-foreground"
          >
            {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </header>
      {open && (
        <div className="fixed inset-x-0 top-[57px] z-30 border-b border-border bg-sidebar p-3 shadow-lg lg:hidden">
          <NavList onNav={() => setOpen(false)} />
        </div>
      )}
      <main className="lg:pl-60">
        <div className="mx-auto max-w-[1600px] px-4 py-6 md:px-8 md:py-8">{children}</div>
      </main>
    </div>
  );
}
