import type { ReactNode } from "react";
import { AlertTriangle, RotateCw } from "lucide-react";
import { formatDistanceToNowStrict } from "date-fns";
import { cn } from "@/lib/utils";

export function ago(d?: string | null) {
  if (!d) return "never";
  try {
    return formatDistanceToNowStrict(new Date(d), { addSuffix: true });
  } catch {
    return "—";
  }
}

export function PageHeader({
  code,
  title,
  sub,
  actions,
}: {
  code: string;
  title: string;
  sub?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 rise">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-primary">
            {code}
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold leading-tight tracking-tight text-foreground md:text-[32px]">
            {title}
          </h1>
          {sub && (
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{sub}</p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      <div className="fiber-rule mt-4" />
    </div>
  );
}

export function Panel({
  title,
  right,
  children,
  className,
  bodyClass,
}: {
  title?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClass?: string;
}) {
  return (
    <section className={cn("glass rounded-xl", className)}>
      {title && (
        <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            {title}
          </h2>
          {right}
        </header>
      )}
      <div className={cn("p-4", bodyClass)}>{children}</div>
    </section>
  );
}

export function Stat({
  label,
  value,
  unit,
  hint,
  tone = "ink",
  testId,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  hint?: ReactNode;
  tone?: "ink" | "aqua" | "amber" | "red";
  testId?: string;
}) {
  const bar = {
    ink: "bg-primary",
    aqua: "bg-accent",
    amber: "bg-amber-500",
    red: "bg-destructive",
  }[tone];
  return (
    <div className="glass relative overflow-hidden rounded-xl px-4 py-3.5">
      <span className={cn("absolute left-0 top-3 bottom-3 w-[3px] rounded-r-full", bar)} />
      <div className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
        {label}
      </div>
      <div className="mt-1 flex items-baseline gap-1">
        <span className="font-display text-2xl font-bold tnum text-foreground" data-testid={testId}>
          {value}
        </span>
        {unit && <span className="font-mono text-xs text-muted-foreground">{unit}</span>}
      </div>
      {hint && <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}

const statusTone: Record<string, string> = {
  healthy: "bg-emerald-500",
  up: "bg-emerald-500",
  online: "bg-emerald-500",
  active: "bg-emerald-500",
  connected: "bg-emerald-500",
  completed: "bg-emerald-500",
  success: "bg-emerald-500",
  remediated: "bg-emerald-500",
  resolved: "bg-emerald-500",
  operational: "bg-emerald-500",
  degraded: "bg-amber-500",
  warning: "bg-amber-500",
  in_progress: "bg-primary",
  running: "bg-primary",
  syncing: "bg-primary",
  pending: "bg-primary",
  open: "bg-destructive",
  detected: "bg-destructive",
  investigating: "bg-amber-500",
  down: "bg-destructive",
  critical: "bg-destructive",
  failed: "bg-destructive",
  error: "bg-destructive",
  disconnected: "bg-muted-foreground",
  not_started: "bg-muted-foreground",
  provisioning: "bg-primary",
};

export function StatusTag({ status, testId }: { status: string; testId?: string }) {
  const tone = statusTone[status?.toLowerCase()] ?? "bg-muted-foreground";
  const live = ["running", "in_progress", "syncing", "provisioning"].includes(
    status?.toLowerCase(),
  );
  return (
    <span
      data-testid={testId}
      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary/70 px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-foreground"
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", tone, live && "pulse-dot")} />
      {status?.replace(/_/g, " ")}
    </span>
  );
}

export function SeverityTag({ severity }: { severity: string }) {
  const s = severity.toLowerCase();
  const cls =
    s === "critical"
      ? "bg-destructive text-white"
      : s === "high"
        ? "bg-orange-600 text-white"
        : s === "medium" || s === "warning"
          ? "bg-amber-500 text-slate-950"
          : "bg-secondary text-secondary-foreground";
  return (
    <span className={cn("rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider", cls)}>
      {severity}
    </span>
  );
}

export function LevelPips({ level, size = "sm" }: { level: number; size?: "sm" | "lg" }) {
  return (
    <div className="flex items-center gap-[3px]" title={`Autonomy L${level}`}>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <span
          key={i}
          className={cn(
            "rounded-[2px] transition-colors",
            size === "lg" ? "h-5 w-3" : "h-3 w-1.5",
            i <= level ? (i >= 4 ? "bg-amber-500" : "bg-primary") : "bg-border",
          )}
        />
      ))}
      <span className={cn("ml-1.5 font-mono font-semibold text-foreground", size === "lg" ? "text-sm" : "text-[11px]")}>
        L{level}
      </span>
    </div>
  );
}

export function Meter({ pct, className }: { pct: number; className?: string }) {
  const v = Math.max(0, Math.min(100, pct));
  const tone = v > 85 ? "bg-destructive" : v > 65 ? "bg-amber-500" : "bg-accent";
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-secondary", className)}>
      <div
        className={cn("h-full origin-left rounded-full transition-transform duration-500", tone)}
        style={{ width: "100%", transform: `scaleX(${v / 100})` }}
      />
    </div>
  );
}

export function Bone({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-lg bg-secondary", className)} />;
}

export function SkeletonGrid({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Bone key={i} className="h-20" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, i) => (
        <Bone key={i} className="h-14" />
      ))}
    </div>
  );
}

export function ErrorState({ what, onRetry }: { what: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-destructive/40 bg-destructive/5 px-6 py-12 text-center">
      <AlertTriangle className="h-6 w-6 text-destructive" />
      <div className="mt-2 font-display text-lg font-semibold text-foreground">Lost signal: {what}</div>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
        The control plane did not answer. Check the API server, then retry.
      </p>
      {onRetry && (
        <button data-testid="button-retry" onClick={onRetry} className={cn(btn.primary, "mt-4")}>
          <RotateCw className="h-3.5 w-3.5" /> Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="grid-bg flex flex-col items-center justify-center rounded-xl border border-dashed border-border px-6 py-14 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-card text-primary">
        {icon}
      </div>
      <div className="mt-3 font-display text-lg font-semibold text-foreground">{title}</div>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export const btn = {
  glow: "inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-3.5 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-primary-foreground shadow-sm transition active:scale-[.98] hover:bg-primary/90 disabled:opacity-50 disabled:pointer-events-none",
  primary: "inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-primary-foreground shadow-xs transition active:scale-[.98] hover:bg-primary/90 disabled:opacity-50 disabled:pointer-events-none",
  amber: "inline-flex items-center justify-center gap-2 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-primary transition active:scale-[.98] hover:bg-primary/15 disabled:opacity-50 disabled:pointer-events-none",
  aqua: "inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-3 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-accent-foreground transition active:scale-[.98] hover:bg-accent/90 disabled:opacity-50 disabled:pointer-events-none",
  ghost: "inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-card px-3 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-foreground transition active:scale-[.98] hover:bg-secondary disabled:opacity-50 disabled:pointer-events-none",
  danger: "inline-flex items-center justify-center gap-2 rounded-lg border border-destructive/35 bg-destructive/10 px-3 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-destructive transition active:scale-[.98] hover:bg-destructive/15 disabled:opacity-50 disabled:pointer-events-none",
};

export const field =
  "w-full rounded-lg border border-input bg-background px-2.5 py-2 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20";
export const lbl =
  "mb-1 block font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground";
