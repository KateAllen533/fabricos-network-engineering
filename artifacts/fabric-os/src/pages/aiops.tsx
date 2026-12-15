import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ShieldCheck, Wrench, Zap } from "lucide-react";
import { useListAnomalies, getListAnomaliesQueryKey, useRemediateAnomaly, getGetDashboardSummaryQueryKey } from "@workspace/api-client-react";
import type { NetworkAnomaly } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { PageHeader, Bone, ErrorState, EmptyState, SeverityTag, StatusTag, btn, ago } from "@/components/kit";
import { cn } from "@/lib/utils";

const STATUSES = [{ v: "", l: "All" }, { v: "open", l: "Open" }, { v: "remediated", l: "Remediated" }];
const SEV = ["all", "critical", "high", "medium", "low"];

export default function AIOps() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [status, setStatus] = useState("");
  const [sev, setSev] = useState("all");
  const [cat, setCat] = useState("all");
  const q = useListAnomalies(status ? { status } : undefined);
  const [busy, setBusy] = useState<number | null>(null);
  const rem = useRemediateAnomaly({ mutation: {
    onSuccess: (a) => { qc.invalidateQueries({ queryKey: getListAnomaliesQueryKey() }); qc.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() }); toast({ title: "Agent remediation applied", description: a.title }); },
    onSettled: () => setBusy(null),
  } });
  const all = q.data ?? [];
  const cats = ["all", ...Array.from(new Set(all.map((a) => a.category)))];
  const items = all.filter((a) => (sev === "all" || a.severity.toLowerCase() === sev) && (cat === "all" || a.category === cat));
  const chip = (on: boolean) => cn("rounded-sm px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider transition", on ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground");

  return (
    <div>
      <PageHeader code="05 / AIOPS" title="Telemetry & Autonomous Healing" sub="Optical degradation, PFC/ECN storms, BGP flaps and config drift, ranked by predicted impact on running training jobs." />
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="flex rounded-sm border border-border bg-card p-0.5">{STATUSES.map((s) => <button key={s.l} data-testid={`filter-status-${s.l}`} onClick={() => setStatus(s.v)} className={chip(status === s.v)}>{s.l}</button>)}</div>
        <div className="flex rounded-sm border border-border bg-card p-0.5">{SEV.map((s) => <button key={s} data-testid={`filter-sev-${s}`} onClick={() => setSev(s)} className={chip(sev === s)}>{s}</button>)}</div>
        <div className="flex flex-wrap rounded-sm border border-border bg-card p-0.5">{cats.map((c) => <button key={c} data-testid={`filter-cat-${c}`} onClick={() => setCat(c)} className={chip(cat === c)}>{c.replace(/_/g, " ")}</button>)}</div>
      </div>
      {q.isLoading ? <div className="space-y-3">{[0, 1, 2].map((i) => <Bone key={i} className="h-40" />)}</div> : q.isError ? <ErrorState what="anomaly stream" onRetry={() => q.refetch()} /> : !items.length ? (
        <EmptyState icon={<ShieldCheck className="h-5 w-5" />} title="Nothing in this slice" body="No anomalies match these filters. The fabric is holding." />
      ) : (
        <div className="space-y-3">{items.map((a, i) => <Card key={a.id} a={a} i={i} busy={busy === a.id} onFix={() => { setBusy(a.id); rem.mutate({ id: a.id }); }} />)}</div>
      )}
    </div>
  );
}

function Card({ a, i, busy, onFix }: { a: NetworkAnomaly; i: number; busy: boolean; onFix: () => void }) {
  const done = a.status === "remediated" || a.status === "resolved";
  const edge = { critical: "bg-destructive", high: "bg-[hsl(20_85%_52%)]", medium: "bg-[hsl(46_96%_52%)]" }[a.severity.toLowerCase()] ?? "bg-accent";
  return (
    <article data-testid={`card-anomaly-${a.id}`} className={cn("rise relative overflow-hidden glass rounded-xl", done && "opacity-80")} style={{ animationDelay: `${i * 0.04}s` }}>
      <span className={cn("absolute inset-y-0 left-0 w-1", done ? "bg-emerald-600" : edge)} />
      <div className="grid gap-4 p-4 pl-5 lg:grid-cols-[1fr_300px]">
        <div>
          <div className="flex flex-wrap items-center gap-2"><SeverityTag severity={a.severity} /><StatusTag status={a.status} /><span className="font-mono text-[10px] uppercase text-muted-foreground">{a.category.replace(/_/g, " ")}</span></div>
          <h3 className="mt-1.5 font-display text-lg font-semibold">{a.title}</h3>
          <div className="font-mono text-[11px] text-muted-foreground">{a.clusterName} · {a.nodeHostname} · detected {ago(a.detectedAt)}</div>
          <p className="mt-2 text-sm">{a.description}</p>
          <div className="mt-2 text-sm"><span className="font-mono text-[10px] uppercase text-muted-foreground">Recommended · </span>{a.recommendedAction}</div>
          {a.remediationLog && <pre data-testid={`text-remediation-log-${a.id}`} className="mt-3 max-h-40 overflow-auto rounded-sm bg-[hsl(224_34%_3.5%)] border border-white/10 p-3 font-mono text-[11px] text-[hsl(150_45%_72%)]">{a.remediationLog}</pre>}
        </div>
        <div className="flex flex-col gap-2">
          <div className="rounded-sm bg-secondary/60 p-3"><div className="font-mono text-[10px] uppercase text-muted-foreground">Metric</div><div className="font-display text-xl tnum">{a.metricValue}</div></div>
          <div className="rounded-sm border border-[hsl(46_96%_52%)]/50 bg-[hsl(46_96%_52%)]/10 p-3"><div className="flex items-center gap-1 font-mono text-[10px] uppercase"><Zap className="h-3 w-3" />Training-job impact</div><div className="text-sm">{a.predictedImpact}</div></div>
          {done ? <div className="font-mono text-[11px] text-emerald-700">Healed {ago(a.remediatedAt)}</div> : (
            <button data-testid={`button-remediate-${a.id}`} className={btn.aqua} disabled={busy} onClick={onFix}><Wrench className={cn("h-4 w-4", busy && "animate-spin")} />{busy ? "Agent remediating..." : "Auto-remediate"}</button>
          )}
        </div>
      </div>
    </article>
  );
}
