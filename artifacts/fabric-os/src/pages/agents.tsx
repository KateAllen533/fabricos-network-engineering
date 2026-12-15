import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Bot, CheckCircle2, CircleDashed, Radar, XCircle } from "lucide-react";
import { useListAgentRuns, getListAgentRunsQueryKey, useListClusters, useTriggerDiscoveryAgent, getGetDashboardSummaryQueryKey, getListClustersQueryKey, getGetClusterTopologyQueryKey } from "@workspace/api-client-react";
import type { AgentRun } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { PageHeader, Panel, Bone, ErrorState, EmptyState, StatusTag, btn, field, lbl, ago } from "@/components/kit";
import { cn } from "@/lib/utils";

const PROTOCOLS = ["LLDP", "BGP-LS", "gNMI", "InfiniBand SM", "RoCEv2 Telemetry", "SNMP"];
const TARGETS = ["drawio", "visio", "figma"];

export default function Agents() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const clusters = useListClusters();
  const [filter, setFilter] = useState<number | undefined>(undefined);
  const runs = useListAgentRuns(filter ? { clusterId: filter } : undefined);
  const [clusterId, setClusterId] = useState(0);
  const [protocols, setProtocols] = useState<string[]>(["LLDP", "InfiniBand SM", "gNMI"]);
  const [cidr, setCidr] = useState("10.64.0.0/18");
  const [targets, setTargets] = useState<string[]>(["drawio"]);
  const [openId, setOpenId] = useState<number | null>(null);
  useEffect(() => { if (!clusterId && clusters.data?.length) setClusterId(clusters.data[0].id); }, [clusters.data, clusterId]);
  useEffect(() => { if (openId == null && runs.data?.length) setOpenId(runs.data[0].id); }, [runs.data, openId]);

  const m = useTriggerDiscoveryAgent({ mutation: { onSuccess: (r) => {
    qc.invalidateQueries({ queryKey: getListAgentRunsQueryKey() });
    qc.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
    qc.invalidateQueries({ queryKey: getListClustersQueryKey() });
    qc.invalidateQueries({ queryKey: getGetClusterTopologyQueryKey(clusterId) });
    setOpenId(r.run.id);
    toast({ title: "Agent run complete", description: `${r.addedNodes.length} nodes and ${r.addedLinks.length} links mapped.` });
  } } });
  const toggle = (arr: string[], set: (v: string[]) => void, v: string) => set(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const open = runs.data?.find((r) => r.id === openId);

  return (
    <div>
      <PageHeader code="04 / AGENTS" title="Agent Command Center" sub="Dispatch discovery agents across protocol planes and audit every step they take." />
      <div className="grid gap-4 xl:grid-cols-[340px_1fr]">
        <Panel title="Launch discovery" className="h-fit">
          <div className="space-y-3">
            <div><label className={lbl}>Target cluster</label>
              <select data-testid="select-agent-cluster" className={field} value={clusterId || ""} onChange={(e) => setClusterId(Number(e.target.value))}>{(clusters.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
            <div><label className={lbl}>Protocol planes</label>
              <div className="grid grid-cols-2 gap-1.5">{PROTOCOLS.map((p) => <button key={p} data-testid={`toggle-agent-protocol-${p}`} onClick={() => toggle(protocols, setProtocols, p)} className={cn("rounded-sm border px-2 py-1.5 text-left font-mono text-[11px] transition", protocols.includes(p) ? "border-accent bg-accent text-accent-foreground" : "border-border hover:bg-secondary")}>{p}</button>)}</div></div>
            <div><label className={lbl}>Subnet CIDR</label><input data-testid="input-agent-cidr" className={field} value={cidr} onChange={(e) => setCidr(e.target.value)} /></div>
            <div><label className={lbl}>Auto-export to</label>
              <div className="flex gap-1.5">{TARGETS.map((t) => <button key={t} onClick={() => toggle(targets, setTargets, t)} className={cn("rounded-sm border px-2 py-1 font-mono text-[11px]", targets.includes(t) ? "border-primary bg-primary text-primary-foreground" : "border-border")}>{t}</button>)}</div></div>
            <button data-testid="button-launch-agent" className={cn(btn.amber, "w-full")} disabled={m.isPending || !clusterId || !protocols.length} onClick={() => m.mutate({ data: { clusterId, protocols, subnetCidr: cidr, autoMap: true, exportTargets: targets } })}>
              <Radar className={cn("h-4 w-4", m.isPending && "animate-spin")} />{m.isPending ? "Agent sweeping..." : "Launch agent"}
            </button>
            {m.isPending && <div className="rounded-sm bg-sidebar p-2 font-mono text-[11px] text-[hsl(184_60%_70%)]">{protocols.map((p, i) => <div key={p} className="rise" style={{ animationDelay: `${i * 0.3}s` }}>[{String(i + 1).padStart(2, "0")}] handshake {p}</div>)}</div>}
            {m.isError && <div className="text-xs text-destructive">Agent dispatch failed.</div>}
          </div>
        </Panel>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,320px)_1fr]">
          <Panel title="Run history" bodyClass="p-0" right={
            <select data-testid="select-run-filter" className="bg-transparent font-mono text-[10px] uppercase" value={filter ?? ""} onChange={(e) => { setFilter(e.target.value ? Number(e.target.value) : undefined); setOpenId(null); }}>
              <option value="">all clusters</option>{(clusters.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>}>
            {runs.isLoading ? <div className="space-y-2 p-3">{[0, 1, 2, 3].map((i) => <Bone key={i} className="h-12" />)}</div> : runs.isError ? <div className="p-3"><ErrorState what="agent runs" onRetry={() => runs.refetch()} /></div> : !runs.data?.length ? (
              <div className="p-3"><EmptyState icon={<Bot className="h-5 w-5" />} title="No agent runs" body="Launch a discovery sweep to see traces here." /></div>
            ) : (
              <ul className="max-h-[640px] divide-y divide-border overflow-auto">
                {runs.data.map((r) => (
                  <li key={r.id}><button data-testid={`row-agent-run-${r.id}`} onClick={() => setOpenId(r.id)} className={cn("w-full px-3 py-2.5 text-left transition", openId === r.id ? "bg-accent/10" : "hover:bg-secondary/60")}>
                    <div className="flex items-center justify-between gap-2"><span className="truncate text-sm font-medium">{r.title}</span><StatusTag status={r.status} /></div>
                    <div className="font-mono text-[10px] text-muted-foreground">{r.agentType} · {r.clusterName} · {ago(r.createdAt)}</div>
                  </button></li>
                ))}
              </ul>
            )}
          </Panel>
          {open ? <Trace run={open} /> : <Panel title="Execution trace"><p className="text-sm text-muted-foreground">Select a run to inspect its step-by-step trace.</p></Panel>}
        </div>
      </div>
    </div>
  );
}

function Trace({ run }: { run: AgentRun }) {
  const total = run.steps.reduce((a, s) => a + s.durationMs, 0);
  return (
    <Panel title="Execution trace" className="rise" key={run.id}>
      <div className="font-display text-xl font-semibold" data-testid="text-run-title">{run.title}</div>
      <p className="mt-1 text-sm text-muted-foreground">{run.summary}</p>
      <div className="mt-3 grid grid-cols-3 gap-2 font-mono text-xs">
        <div className="rounded-sm bg-secondary/60 p-2"><div className="text-[10px] text-muted-foreground">NODES</div><div className="font-display text-lg">+{run.nodesDiscovered}</div></div>
        <div className="rounded-sm bg-secondary/60 p-2"><div className="text-[10px] text-muted-foreground">LINKS</div><div className="font-display text-lg">+{run.linksMapped}</div></div>
        <div className="rounded-sm bg-secondary/60 p-2"><div className="text-[10px] text-muted-foreground">WALL TIME</div><div className="font-display text-lg">{(total / 1000).toFixed(2)}s</div></div>
      </div>
      <ol className="relative mt-4 space-y-0 border-l border-border pl-5">
        {run.steps.map((s, i) => {
          const ok = ["completed", "success", "done"].includes(s.status);
          const bad = ["failed", "error"].includes(s.status);
          const Icon = ok ? CheckCircle2 : bad ? XCircle : CircleDashed;
          return (
            <li key={s.step} className="rise relative pb-4" style={{ animationDelay: `${i * 0.06}s` }} data-testid={`step-${s.step}`}>
              <Icon className={cn("absolute -left-[27px] top-0.5 h-4 w-4 bg-card", ok ? "text-emerald-600" : bad ? "text-destructive" : "text-accent")} />
              <div className="flex items-center justify-between gap-2"><span className="font-mono text-xs font-semibold">{String(s.step).padStart(2, "0")} {s.action}</span><span className="font-mono text-[10px] text-muted-foreground tnum">{s.durationMs} ms</span></div>
              <div className="text-sm text-muted-foreground">{s.detail}</div>
              <div className="mt-1 h-1 overflow-hidden rounded-full bg-secondary"><div className="h-full bg-accent" style={{ width: `${total ? (s.durationMs / total) * 100 : 0}%` }} /></div>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}
