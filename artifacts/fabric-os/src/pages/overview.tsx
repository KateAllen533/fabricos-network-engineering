import { Link } from "wouter";
import { ArrowUpRight, Bot, Sparkles } from "lucide-react";
import { useGetDashboardSummary, useListAnomalies, useListAgentRuns, useListClusters } from "@workspace/api-client-react";
import { PageHeader, Panel, Stat, SkeletonGrid, ErrorState, LevelPips, Meter, SeverityTag, StatusTag, EmptyState, ago, btn } from "@/components/kit";

const FAB_COLORS = ["hsl(184 72% 38%)", "hsl(46 96% 52%)", "hsl(274 52% 54%)", "hsl(216 42% 26%)", "hsl(352 74% 54%)"];

export default function Overview() {
  const sum = useGetDashboardSummary();
  const anomalies = useListAnomalies();
  const runs = useListAgentRuns();
  const clusters = useListClusters();

  if (sum.isLoading) return <><PageHeader code="01 / NOC" title="Global Fabric Overview" /><SkeletonGrid rows={5} /></>;
  if (sum.isError || !sum.data) return <ErrorState what="dashboard summary" onRetry={() => sum.refetch()} />;
  const d = sum.data;
  const totalAcc = d.fabricBreakdown.reduce((a, f) => a + f.acceleratorCount, 0) || 1;
  const open = (anomalies.data ?? []).filter((a) => a.status !== "remediated" && a.status !== "resolved");

  return (
    <div>
      <PageHeader code="01 / NOC" title="Global Fabric Overview" sub={`Last autonomous discovery ${ago(d.lastDiscoveryAt)}. ${d.totalClusters} clusters under agent supervision.`}
        actions={
          <>
            <Link href="/studio" data-testid="link-open-studio" className={btn.glow}><Sparkles className="h-4 w-4" />AI Design Studio</Link>
            <Link href="/agents" data-testid="link-launch-agent" className={btn.ghost}><Bot className="h-4 w-4" />Launch discovery</Link>
          </>
        } />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6 rise">
        <Stat label="Clusters" value={d.totalClusters} testId="text-total-clusters" />
        <Stat label="Accelerators" value={d.totalAccelerators.toLocaleString()} tone="amber" testId="text-total-accelerators" />
        <Stat label="Mapped nodes" value={d.totalNodes.toLocaleString()} tone="aqua" testId="text-total-nodes" />
        <Stat label="Mapped links" value={d.totalLinks.toLocaleString()} tone="aqua" testId="text-total-links" />
        <Stat label="Fabric health" value={d.averageHealthScore.toFixed(1)} unit="/100" testId="text-health" />
        <Stat label="Active anomalies" value={d.activeAnomalies} tone={d.activeAnomalies ? "red" : "aqua"} testId="text-anomalies" />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.1fr_1fr]">
        <div className="relative overflow-hidden rounded-md bg-sidebar p-5 text-sidebar-foreground rise">
          <div className="absolute inset-0 opacity-[.07] grid-bg" />
          <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[hsl(46_96%_54%)]">Autonomy maturity</div>
              <div className="font-display text-6xl font-bold text-foreground">L{d.autonomyLevel}<span className="text-2xl text-muted-foreground"> / 5</span></div>
              <div className="mt-1 text-sm">Plan completion {d.planCompletionPercent.toFixed(1)}% · {d.connectedIntegrations}/{d.totalIntegrations} connectors live</div>
            </div>
            <div className="flex items-end gap-1.5">
              {[0, 1, 2, 3, 4, 5].map((l) => (
                <div key={l} className="flex flex-col items-center gap-1">
                  <div className={l <= d.autonomyLevel ? (l >= 4 ? "bg-[hsl(46_96%_54%)]" : "bg-[hsl(184_72%_44%)]") : "bg-sidebar-accent"} style={{ width: 22, height: 16 + l * 12 }} />
                  <span className="font-mono text-[10px]">L{l}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="relative mt-5 h-1 rounded-full bg-sidebar-accent"><div className="h-full rounded-full bg-[hsl(46_96%_54%)]" style={{ width: `${d.planCompletionPercent}%` }} /></div>
        </div>

        <Panel title="Fabric breakdown" right={<span className="font-mono text-[10px] text-muted-foreground">by accelerators</span>}>
          <div className="flex h-3 overflow-hidden rounded-full">
            {d.fabricBreakdown.map((f, i) => <div key={f.fabricType} style={{ width: `${(f.acceleratorCount / totalAcc) * 100}%`, background: FAB_COLORS[i % 5] }} />)}
          </div>
          <table className="mt-3 w-full text-sm">
            <thead><tr className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground"><th className="py-1 text-left font-medium">Fabric</th><th className="text-right font-medium">Clusters</th><th className="text-right font-medium">Nodes</th><th className="text-right font-medium">Accel.</th></tr></thead>
            <tbody>
              {d.fabricBreakdown.map((f, i) => (
                <tr key={f.fabricType} className="border-t border-border" data-testid={`row-fabric-${i}`}>
                  <td className="py-1.5"><span className="mr-2 inline-block h-2 w-2 rounded-[1px]" style={{ background: FAB_COLORS[i % 5] }} />{f.fabricType}</td>
                  <td className="text-right font-mono tnum">{f.clusterCount}</td>
                  <td className="text-right font-mono tnum">{f.nodeCount}</td>
                  <td className="text-right font-mono tnum">{f.acceleratorCount.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Panel title="Cluster fleet" className="xl:col-span-1" right={<Link href="/clusters" className="font-mono text-[10px] uppercase text-accent">all</Link>} bodyClass="p-0">
          {clusters.isLoading ? <div className="p-4"><SkeletonGrid rows={2} /></div> : (clusters.data ?? []).length === 0 ? <div className="p-4 text-sm text-muted-foreground">No clusters onboarded.</div> : (
            <ul className="divide-y divide-border">
              {(clusters.data ?? []).slice(0, 7).map((c) => (
                <li key={c.id} className="px-4 py-2.5" data-testid={`row-cluster-${c.id}`}>
                  <div className="flex items-center justify-between gap-2"><span className="truncate font-medium">{c.name}</span><LevelPips level={c.autonomyLevel} /></div>
                  <div className="mt-1 flex items-center gap-3 font-mono text-[11px] text-muted-foreground"><span>{c.acceleratorType} x{c.acceleratorCount}</span><Meter pct={c.healthScore} className="flex-1" /><span className="tnum">{c.healthScore.toFixed(0)}</span></div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title={`Active AIOps alerts · ${open.length}`} right={<Link href="/aiops" className="font-mono text-[10px] uppercase text-accent">console</Link>} bodyClass="p-0">
          {anomalies.isLoading ? <div className="p-4"><SkeletonGrid rows={2} /></div> : open.length === 0 ? <div className="p-4"><EmptyState icon={<Activity2 />} title="Fabric is quiet" body="No open optical, congestion, or routing anomalies." /></div> : (
            <ul className="divide-y divide-border">
              {open.slice(0, 6).map((a) => (
                <li key={a.id} className="px-4 py-2.5" data-testid={`row-alert-${a.id}`}>
                  <div className="flex items-center gap-2"><SeverityTag severity={a.severity} /><span className="truncate text-sm font-medium">{a.title}</span></div>
                  <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">{a.clusterName} · {a.nodeHostname} · {ago(a.detectedAt)}</div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Recent agent runs" right={<Link href="/agents" className="font-mono text-[10px] uppercase text-accent">traces</Link>} bodyClass="p-0">
          {runs.isLoading ? <div className="p-4"><SkeletonGrid rows={2} /></div> : (runs.data ?? []).length === 0 ? <div className="p-4 text-sm text-muted-foreground">No runs yet.</div> : (
            <ul className="divide-y divide-border">
              {(runs.data ?? []).slice(0, 6).map((r) => (
                <li key={r.id} className="flex items-start justify-between gap-2 px-4 py-2.5" data-testid={`row-run-${r.id}`}>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{r.title}</div>
                    <div className="font-mono text-[11px] text-muted-foreground">{r.agentType} · +{r.nodesDiscovered}n / +{r.linksMapped}l · {ago(r.createdAt)}</div>
                  </div>
                  <StatusTag status={r.status} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}

function Activity2() {
  return <ArrowUpRight className="h-5 w-5" />;
}
