import { useEffect, useState } from "react";
import { Link } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Bot,
  CheckCircle2,
  CircleDashed,
  Network,
  Radar,
  Sparkles,
  UserCog,
  XCircle,
} from "lucide-react";
import {
  useListAgentRuns,
  getListAgentRunsQueryKey,
  useListClusters,
  useTriggerDiscoveryAgent,
  getGetDashboardSummaryQueryKey,
  getListClustersQueryKey,
  getGetClusterTopologyQueryKey,
} from "@workspace/api-client-react";
import type { AgentRun } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import {
  PageHeader,
  Panel,
  Bone,
  ErrorState,
  EmptyState,
  StatusTag,
  btn,
  field,
  lbl,
  ago,
} from "@/components/kit";
import { cn } from "@/lib/utils";

const PROTOCOLS = ["LLDP", "BGP-LS", "gNMI", "InfiniBand SM", "RoCEv2 Telemetry", "SNMP"];
const TARGETS = ["drawio", "visio", "figma"];

interface ProfileAgent {
  id: number;
  name: string;
  specialty: string;
  systemPrompt: string;
  autonomyLevel: number;
  enabled: boolean;
  signedBy: string;
}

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

  const profileQ = useQuery<{ agents: ProfileAgent[] }>({
    queryKey: ["user-profile"],
    queryFn: async () => {
      const r = await fetch(`${import.meta.env.BASE_URL}api/profile`);
      if (!r.ok) throw new Error("Failed");
      return r.json();
    },
  });

  useEffect(() => {
    if (!clusterId && clusters.data?.length) setClusterId(clusters.data[0].id);
  }, [clusters.data, clusterId]);
  useEffect(() => {
    if (openId == null && runs.data?.length) setOpenId(runs.data[0].id);
  }, [runs.data, openId]);

  const m = useTriggerDiscoveryAgent({
    mutation: {
      onSuccess: (r) => {
        qc.invalidateQueries({ queryKey: getListAgentRunsQueryKey() });
        qc.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
        qc.invalidateQueries({ queryKey: getListClustersQueryKey() });
        qc.invalidateQueries({ queryKey: getGetClusterTopologyQueryKey(clusterId) });
        setOpenId(r.run.id);
        toast({
          title: "Agent run complete",
          description: `${r.addedNodes.length} nodes and ${r.addedLinks.length} links mapped.`,
        });
      },
    },
  });
  const toggle = (arr: string[], set: (v: string[]) => void, v: string) =>
    set(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const open = runs.data?.find((r) => r.id === openId);
  const byoAgents = profileQ.data?.agents ?? [];

  return (
    <div>
      <PageHeader
        code="04 / AGENT COMMAND"
        title="Agent Command Center"
        sub="Monitor every autonomous run from AI Design Studio and live network discovery, inspect step-by-step traces, or jump straight back into Studio to redesign any cluster."
        actions={
          <>
            <Link href="/profile" data-testid="link-configure-byo-agents" className={btn.ghost}>
              <UserCog className="h-4 w-4" />
              BYO Agents
            </Link>
            <Link
              href={clusterId ? `/studio?clusterId=${clusterId}` : "/studio"}
              data-testid="link-open-studio-header"
              className={btn.glow}
            >
              <Sparkles className="h-4 w-4" />
              Open AI Design Studio
            </Link>
          </>
        }
      />

      {/* Active BYO Agents connected to AI Design Studio */}
      {byoAgents.length > 0 && (
        <div className="mb-4 grid gap-3 md:grid-cols-2">
          {byoAgents.map((a) => (
            <div
              key={a.id}
              className="glass flex flex-col justify-between gap-3 rounded-xl p-3.5 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Bot className="h-4 w-4 text-primary" />
                  <span className="font-display text-sm font-semibold text-foreground">{a.name}</span>
                  <StatusTag status={a.enabled ? "active" : "disconnected"} />
                  <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
                    Signed: {a.signedBy}
                  </span>
                </div>
                <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">{a.systemPrompt}</p>
              </div>
              <Link
                href={`/studio?prompt=${encodeURIComponent(a.systemPrompt)}`}
                data-testid={`link-run-byo-agent-${a.id}`}
                className={cn(btn.amber, "shrink-0")}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Run in Studio
              </Link>
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[340px_1fr]">
        <Panel title="Scan live network (Discovery)" className="h-fit">
          <p className="mb-3 text-xs text-muted-foreground">
            Run a live LLDP, BGP-LS, gNMI, or InfiniBand sweep to discover new switches and links on an existing cluster, then open the result in Studio or Mapping Studio.
          </p>
          <div className="space-y-3">
            <div>
              <label className={lbl}>Target cluster</label>
              <select
                data-testid="select-agent-cluster"
                className={field}
                value={clusterId || ""}
                onChange={(e) => setClusterId(Number(e.target.value))}
              >
                {(clusters.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={lbl}>Protocol planes</label>
              <div className="grid grid-cols-2 gap-1.5">
                {PROTOCOLS.map((p) => (
                  <button
                    key={p}
                    data-testid={`toggle-agent-protocol-${p}`}
                    onClick={() => toggle(protocols, setProtocols, p)}
                    className={cn(
                      "rounded-md border px-2 py-1.5 text-left font-mono text-[11px] transition",
                      protocols.includes(p)
                        ? "border-primary bg-primary/15 text-primary font-semibold"
                        : "border-border text-muted-foreground hover:bg-secondary",
                    )}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className={lbl}>Subnet CIDR</label>
              <input
                data-testid="input-agent-cidr"
                className={field}
                value={cidr}
                onChange={(e) => setCidr(e.target.value)}
              />
            </div>
            <div>
              <label className={lbl}>Auto-export to</label>
              <div className="flex gap-1.5">
                {TARGETS.map((t) => (
                  <button
                    key={t}
                    onClick={() => toggle(targets, setTargets, t)}
                    className={cn(
                      "rounded-md border px-2.5 py-1 font-mono text-[11px]",
                      targets.includes(t)
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border text-muted-foreground",
                    )}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
            <button
              data-testid="button-launch-agent"
              className={cn(btn.primary, "w-full")}
              disabled={m.isPending || !clusterId || !protocols.length}
              onClick={() =>
                m.mutate({
                  data: {
                    clusterId,
                    protocols,
                    subnetCidr: cidr,
                    autoMap: true,
                    exportTargets: targets,
                  },
                })
              }
            >
              <Radar className={cn("h-4 w-4", m.isPending && "animate-spin")} />
              {m.isPending ? "Agent sweeping..." : "Run Discovery Sweep"}
            </button>
            {clusterId > 0 && (
              <Link
                href={`/studio?clusterId=${clusterId}`}
                data-testid="link-redesign-selected-cluster"
                className={cn(btn.ghost, "w-full")}
              >
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                Redesign This Cluster in Studio
              </Link>
            )}
            {m.isPending && (
              <div className="rounded-lg bg-secondary p-2 font-mono text-[11px] text-primary">
                {protocols.map((p, i) => (
                  <div key={p} className="rise" style={{ animationDelay: `${i * 0.3}s` }}>
                    [{String(i + 1).padStart(2, "0")}] handshake {p}
                  </div>
                ))}
              </div>
            )}
            {m.isError && <div className="text-xs text-destructive">Agent dispatch failed.</div>}
          </div>
        </Panel>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,320px)_1fr]">
          <Panel
            title="All agent runs (Studio + Discovery)"
            bodyClass="p-0"
            right={
              <select
                data-testid="select-run-filter"
                className="bg-transparent font-mono text-[10px] uppercase text-muted-foreground"
                value={filter ?? ""}
                onChange={(e) => {
                  setFilter(e.target.value ? Number(e.target.value) : undefined);
                  setOpenId(null);
                }}
              >
                <option value="">all clusters</option>
                {(clusters.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            }
          >
            {runs.isLoading ? (
              <div className="space-y-2 p-3">
                {[0, 1, 2, 3].map((i) => (
                  <Bone key={i} className="h-12" />
                ))}
              </div>
            ) : runs.isError ? (
              <div className="p-3">
                <ErrorState what="agent runs" onRetry={() => runs.refetch()} />
              </div>
            ) : !runs.data?.length ? (
              <div className="p-3">
                <EmptyState
                  icon={<Bot className="h-5 w-5" />}
                  title="No agent runs"
                  body="Generate a fabric in AI Design Studio or launch a discovery sweep to see traces here."
                  action={
                    <Link href="/studio" className={btn.primary}>
                      Open Design Studio
                    </Link>
                  }
                />
              </div>
            ) : (
              <ul className="max-h-[640px] divide-y divide-border overflow-auto">
                {runs.data.map((r) => (
                  <li key={r.id}>
                    <button
                      data-testid={`row-agent-run-${r.id}`}
                      onClick={() => setOpenId(r.id)}
                      className={cn(
                        "w-full px-3 py-2.5 text-left transition",
                        openId === r.id ? "bg-primary/10" : "hover:bg-secondary/60",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium text-foreground">{r.title}</span>
                        <StatusTag status={r.status} />
                      </div>
                      <div className="font-mono text-[10px] text-muted-foreground">
                        {r.agentType} · {r.clusterName} · {ago(r.createdAt)}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          {open ? (
            <Trace run={open} />
          ) : (
            <Panel title="Execution trace">
              <p className="text-sm text-muted-foreground">
                Select any run on the left to inspect its step-by-step trace and jump straight to AI Design Studio or Mapping Studio.
              </p>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}

function Trace({ run }: { run: AgentRun }) {
  const total = run.steps.reduce((a, s) => a + s.durationMs, 0);
  return (
    <Panel
      title="Execution trace"
      className="rise"
      key={run.id}
      right={
        run.clusterId ? (
          <div className="flex items-center gap-1.5">
            <Link
              href={`/studio?clusterId=${run.clusterId}`}
              data-testid="button-trace-open-studio"
              className="inline-flex items-center gap-1 rounded-md bg-primary/15 px-2 py-1 font-mono text-[10px] font-semibold uppercase text-primary hover:bg-primary/25"
            >
              <Sparkles className="h-3 w-3" />
              Open in Studio
            </Link>
            <Link
              href={`/topology?clusterId=${run.clusterId}`}
              data-testid="button-trace-open-topology"
              className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 font-mono text-[10px] uppercase text-foreground hover:border-primary"
            >
              <Network className="h-3 w-3" />
              3D Map
              <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
        ) : undefined
      }
    >
      <div className="font-display text-xl font-bold text-foreground" data-testid="text-run-title">
        {run.title}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{run.summary}</p>
      <div className="mt-3 grid grid-cols-3 gap-2 font-mono text-xs">
        <div className="rounded-lg border border-border bg-secondary/40 p-2.5">
          <div className="text-[10px] text-muted-foreground">NODES</div>
          <div className="font-display text-lg font-bold text-foreground">+{run.nodesDiscovered}</div>
        </div>
        <div className="rounded-lg border border-border bg-secondary/40 p-2.5">
          <div className="text-[10px] text-muted-foreground">LINKS</div>
          <div className="font-display text-lg font-bold text-foreground">+{run.linksMapped}</div>
        </div>
        <div className="rounded-lg border border-border bg-secondary/40 p-2.5">
          <div className="text-[10px] text-muted-foreground">WALL TIME</div>
          <div className="font-display text-lg font-bold text-foreground">{(total / 1000).toFixed(2)}s</div>
        </div>
      </div>
      <ol className="relative mt-4 space-y-0 border-l border-border pl-5">
        {run.steps.map((s, i) => {
          const ok = ["completed", "success", "done"].includes(s.status);
          const bad = ["failed", "error"].includes(s.status);
          const Icon = ok ? CheckCircle2 : bad ? XCircle : CircleDashed;
          return (
            <li
              key={s.step}
              className="rise relative pb-4"
              style={{ animationDelay: `${i * 0.06}s` }}
              data-testid={`step-${s.step}`}
            >
              <Icon
                className={cn(
                  "absolute -left-[27px] top-0.5 h-4 w-4 bg-card",
                  ok ? "text-emerald-500" : bad ? "text-destructive" : "text-primary",
                )}
              />
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-foreground">
                  {String(s.step).padStart(2, "0")} {s.action}
                </span>
                <span className="font-mono text-[10px] text-muted-foreground tnum">
                  {s.durationMs} ms
                </span>
              </div>
              <div className="text-sm text-muted-foreground">{s.detail}</div>
              <div className="mt-1 h-1 overflow-hidden rounded-full bg-secondary">
                <div
                  className="h-full bg-primary"
                  style={{ width: `${total ? (s.durationMs / total) * 100 : 0}%` }}
                />
              </div>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}
