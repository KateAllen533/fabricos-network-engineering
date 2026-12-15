import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, Check, Clock, Copy, Cpu, Download, History, Layers, Radar, ShieldCheck, Sparkles, Wand2, X } from "lucide-react";
import {
  useRunDesignStudioAgent, useListClusters, useUpdateTopologyNode, useExportClusterDiagram, useTriggerDiscoveryAgent,
  getListClustersQueryKey, getGetDashboardSummaryQueryKey, getListAgentRunsQueryKey, getGetClusterTopologyQueryKey,
} from "@workspace/api-client-react";
import type { DesignStudioResult, DiagramExportInputFormat, DiagramExportInputLayer } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { HDCanvas, roleOf } from "@/components/hd-canvas";
import { FabricK8sMapper } from "@/components/fabric-k8s-mapper";
import { RealtimeTelemetryPanel } from "@/components/realtime-telemetry";
import { StatusTag, Meter, btn, field, lbl } from "@/components/kit";
import { cn } from "@/lib/utils";

const PRESETS = [
  { t: "B200 XDR Fat-Tree + K8s", p: "Design a 2048-GPU NVIDIA B200 8-rail InfiniBand XDR 800G Fat-Tree fabric with 2 border gateways, Kubernetes Multus SR-IOV RDMA container pods, PostgreSQL vector database, and SHARP v3 collectives" },
  { t: "Juniper QFX5240 + Apstra", p: "Design a 1024-GPU NVIDIA H200 Juniper Junos Evolved QFX5240-64OD 800G RoCEv2 Clos fabric with PTX10008 border gateways, Apstra BGP-EVPN DLB, Kubernetes SR-IOV pods, and vector database" },
  { t: "Azure ND H200 + AKS + ER", p: "Design a 1024-GPU Microsoft Azure NDv5 H200 Managed Network Fabric with 800G Azure SONiC leaf-spine, 2 ExpressRoute Direct 400G gateways, AKS Azure CNI RDMA pods, and Managed Lustre database" },
  { t: "TPU v6e OCS Torus", p: "Build a 1024-TPU v6e 3D Torus Optical Circuit Switch pod with 64-way ECMP DCN uplinks and checkpoint database storage" },
  { t: "H200 RoCEv2 Clos + K8s", p: "Design a 512-GPU H200 Arista 800G RoCEv2 Leaf-Spine Clos with BGP-EVPN, Priority 3 PFC, ECN 120KB-1200KB, and Cilium Kubernetes containers" },
];
const VENDORS = ["Auto", "NVIDIA UFM", "Juniper Junos", "Microsoft Azure", "Arista EOS", "Cisco NX-OS", "SONiC", "Google OCS"];
const LAYERS: DiagramExportInputLayer[] = ["all", "physical", "roce_ib", "bgp_evpn", "kubernetes", "management"];
const FORMATS: { f: DiagramExportInputFormat; name: string }[] = [
  { f: "drawio", name: "Draw.io" }, { f: "visio", name: "Visio" }, { f: "figma_svg", name: "Figma SVG" }, { f: "figma_json", name: "Figma JSON" },
];
type Hist = { id: number; prompt: string; vendor: string; mode: string; result: DesignStudioResult; at: string };

export default function Studio() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const clusters = useListClusters();
  const [prompt, setPrompt] = useState(PRESETS[0].p);
  const [vendor, setVendor] = useState("Auto");
  const [mode, setMode] = useState<"create_cluster" | "update_cluster">("create_cluster");
  const [targetId, setTargetId] = useState<number>(0);
  const [history, setHistory] = useState<Hist[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [tab, setTab] = useState<"config" | "k8s" | "telemetry" | "bom" | "trace">("config");
  const [layer, setLayer] = useState<DiagramExportInputLayer>("all");
  const [selNode, setSelNode] = useState<number | null>(null);
  const [selLink, setSelLink] = useState<number | null>(null);
  const [selectedAgentId, setSelectedAgentId] = useState<string>("default");

  const profileQ = useQuery<{
    profile: { displayName: string };
    models: { id: number; name: string; isDefault: boolean }[];
    agents: { id: number; name: string; specialty: string; systemPrompt: string; autonomyLevel: number; enabled: boolean; signedBy: string }[];
  }>({
    queryKey: ["user-profile"],
    queryFn: async () => {
      const r = await fetch(`${import.meta.env.BASE_URL}api/profile`);
      if (!r.ok) throw new Error("Failed");
      return r.json();
    },
  });

  const discovery = useTriggerDiscoveryAgent({
    mutation: {
      onSuccess: (r) => {
        qc.invalidateQueries({ queryKey: getListAgentRunsQueryKey() });
        qc.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
        qc.invalidateQueries({ queryKey: getListClustersQueryKey() });
        if (active?.cluster.id) qc.invalidateQueries({ queryKey: getGetClusterTopologyQueryKey(active.cluster.id) });
        toast({ title: "Discovery agent sweep complete", description: `Mapped +${r.addedNodes.length} nodes & +${r.addedLinks.length} links` });
      },
    },
  });

  const studioAgents = (profileQ.data?.agents ?? []).filter((a) => a.enabled);
  const defaultModel = profileQ.data?.models.find((m) => m.isDefault)?.name ?? "Default LLM";

  // Sync deep-links from Agent Command Center (/studio?clusterId=... or /studio?prompt=...)
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const cid = Number(sp.get("clusterId"));
    const pr = sp.get("prompt");
    if (cid && !Number.isNaN(cid)) {
      setMode("update_cluster");
      setTargetId(cid);
    }
    if (pr && pr.trim().length >= 8) {
      setPrompt(pr.trim());
    }
  }, []);

  const active = history.find((h) => h.id === activeId)?.result ?? null;

  const run = useRunDesignStudioAgent({
    mutation: {
      onSuccess: (r, vars) => {
        qc.invalidateQueries({ queryKey: getListClustersQueryKey() });
        qc.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
        qc.invalidateQueries({ queryKey: getListAgentRunsQueryKey() });
        qc.invalidateQueries({ queryKey: getGetClusterTopologyQueryKey(r.cluster.id) });
        const id = Date.now();
        setHistory((h) => [{ id, prompt: vars.data.prompt, vendor: vars.data.vendorPreference ?? "Auto", mode: vars.data.mode ?? "create_cluster", result: r, at: new Date().toLocaleTimeString() }, ...h]);
        setActiveId(id); setSelNode(null); setSelLink(null); setTab("config");
        toast({ title: `Synthesized ${r.cluster.name}`, description: `${r.nodes.length} nodes · ${r.links.length} links · ${r.bom.length} BOM lines` });
      },
      onError: () => toast({ title: "Studio agent failed", description: "The design agent could not synthesize this prompt.", variant: "destructive" }),
    },
  });

  const updateNode = useUpdateTopologyNode();
  const upRef = useRef(updateNode.mutate); upRef.current = updateNode.mutate;

  const submit = () => {
    if (prompt.trim().length < 8) return;
    run.mutate({ data: { prompt: prompt.trim(), mode, clusterId: mode === "update_cluster" && targetId ? targetId : null, vendorPreference: vendor === "Auto" ? null : vendor } });
  };

  const persistMove = (id: number, x: number, y: number) => {
    upRef.current({ id, data: { posX: x, posY: y } });
    setHistory((h) => h.map((e) => e.id !== activeId ? e : { ...e, result: { ...e.result, nodes: e.result.nodes.map((n) => n.id === id ? { ...n, posX: x, posY: y } : n) } }));
  };

  const sel = active?.nodes.find((n) => n.id === selNode);
  const link = active?.links.find((l) => l.id === selLink);
  const name = (id: number) => active?.nodes.find((n) => n.id === id)?.hostname ?? `#${id}`;

  return (
    <div className="space-y-4">
      <div className="rise flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.22em] text-primary"><Sparkles className="h-3.5 w-3.5" />AI Design Studio</div>
          <h1 className="text-fiber font-display text-3xl font-semibold md:text-[40px] md:leading-[1.05]">Describe the fabric. Watch it compile.</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Plain-English intent in, validated topology, vendor config, and bill of materials out. Every design lands as a live cluster you can drag, inspect, and export.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/agents" data-testid="link-studio-to-agents" className={btn.ghost}>
            <Bot className="h-3.5 w-3.5 text-primary" />Agent Command Center
          </Link>
          {active && <div className="glass flex items-center gap-4 rounded-xl px-4 py-2.5 font-mono text-[11px]">
            <div><div className="text-muted-foreground">CLUSTER</div><div className="font-semibold text-foreground" data-testid="text-studio-cluster">{active.cluster.name}</div></div>
            <div><div className="text-muted-foreground">ACCEL</div><div className="tnum font-semibold text-foreground">{active.cluster.acceleratorCount} {active.cluster.acceleratorType}</div></div>
            <div><div className="text-muted-foreground">BW</div><div className="tnum font-semibold text-primary">{active.cluster.bandwidthTbps} Tbps</div></div>
          </div>}
        </div>
      </div>

      <div className="grid gap-4 2xl:grid-cols-[360px_minmax(0,1fr)_420px] xl:grid-cols-[340px_minmax(0,1fr)]">
        {/* Prompt console */}
        <div className="space-y-4">
          <section className="glass rounded-xl p-4">
            <div className="mb-3 flex rounded-lg border border-border bg-secondary/70 p-0.5">
              {([["create_cluster", "Create new"], ["update_cluster", "Redesign existing"]] as const).map(([m, l]) => (
                <button key={m} data-testid={`button-mode-${m}`} onClick={() => setMode(m)} className={cn("flex-1 rounded-md px-2 py-1.5 font-mono text-[10px] uppercase tracking-wider transition", mode === m ? "bg-card text-primary shadow-xs font-semibold" : "text-muted-foreground hover:text-foreground")}>{l}</button>
              ))}
            </div>
            {/* Integrated BYO Agent Bot selector right inside Studio */}
            <div className="mb-3 rounded-lg border border-border bg-secondary/40 p-2.5">
              <div className="mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-primary">
                  <Bot className="h-3.5 w-3.5" />Active Agent Bot
                </span>
                <Link href="/profile" className="font-mono text-[9px] uppercase text-muted-foreground hover:text-primary">
                  {defaultModel} · Edit
                </Link>
              </div>
              <select
                data-testid="select-studio-agent"
                className={cn(field, "py-1.5 font-mono text-xs")}
                value={selectedAgentId}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedAgentId(val);
                  const found = studioAgents.find((a) => String(a.id) === val);
                  if (found?.systemPrompt) setPrompt(found.systemPrompt);
                }}
              >
                <option value="default">FabricOS Autonomous Architect (Built-in)</option>
                {studioAgents.map((a) => (
                  <option key={a.id} value={String(a.id)}>
                    {a.name} (L{a.autonomyLevel} · Signed: {a.signedBy})
                  </option>
                ))}
              </select>
            </div>
            {mode === "update_cluster" && (
              <div className="mb-3"><label className={lbl}>Target cluster</label>
                <select data-testid="select-target-cluster" className={cn(field, "font-mono text-xs")} value={targetId || ""} onChange={(e) => setTargetId(Number(e.target.value))}>
                  <option value="">Select a cluster</option>
                  {(clusters.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name} · {c.datacenter}</option>)}
                </select></div>
            )}
            <label className={lbl}>Design intent</label>
            <div className="relative rounded-lg border border-input bg-background focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
              <textarea data-testid="input-prompt" rows={7} value={prompt} onChange={(e) => setPrompt(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit(); }}
                className="w-full resize-none bg-transparent p-3 text-[13px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground" placeholder="Design a 1024-GPU ..." />
              <div className="flex items-center justify-between border-t border-border px-3 py-1.5 font-mono text-[10px] text-muted-foreground"><span>{prompt.length} chars</span><span>Ctrl + Enter</span></div>
            </div>
            <label className={cn(lbl, "mt-3")}>Vendor preference</label>
            <div className="flex flex-wrap gap-1.5">
              {VENDORS.map((v) => <button key={v} data-testid={`button-vendor-${v}`} onClick={() => setVendor(v)} className={cn("rounded-md border px-2 py-1 font-mono text-[10px] transition", vendor === v ? "border-primary bg-primary/10 text-primary font-semibold" : "border-border text-muted-foreground hover:text-foreground")}>{v}</button>)}
            </div>
            <button data-testid="button-generate-design" className={cn(btn.glow, "mt-4 w-full py-2.5")} disabled={run.isPending || prompt.trim().length < 8 || (mode === "update_cluster" && !targetId)} onClick={submit}>
              <Wand2 className={cn("h-4 w-4", run.isPending && "animate-pulse")} />{run.isPending ? "Agent synthesizing..." : mode === "create_cluster" ? "Generate design" : "Redesign cluster"}
            </button>
            {(active?.cluster.id || targetId > 0) && (
              <button
                data-testid="button-studio-discovery"
                className={cn(btn.ghost, "mt-2 w-full")}
                disabled={discovery.isPending}
                onClick={() =>
                  discovery.mutate({
                    data: {
                      clusterId: active?.cluster.id ?? targetId,
                      protocols: ["LLDP", "BGP-LS", "gNMI", "InfiniBand SM"],
                      subnetCidr: "10.64.0.0/18",
                      autoMap: true,
                      exportTargets: ["drawio"],
                    },
                  })
                }
              >
                <Radar className={cn("h-3.5 w-3.5 text-primary", discovery.isPending && "animate-spin")} />
                {discovery.isPending ? "Sweeping live fabric..." : "Run Live Discovery Sweep"}
              </button>
            )}
          </section>

          <section className="glass rounded-xl p-4">
            <div className={lbl}>Studio presets</div>
            <div className="space-y-1.5">
              {PRESETS.map((p, i) => (
                <button key={p.t} data-testid={`button-preset-${i}`} onClick={() => setPrompt(p.p)} className="group block w-full rounded-lg border border-border bg-secondary/40 px-3 py-2 text-left transition hover:border-primary/40 hover:bg-primary/5">
                  <div className="font-display text-[13px] font-semibold text-foreground group-hover:text-primary">{p.t}</div>
                  <div className="line-clamp-2 text-[11px] text-muted-foreground">{p.p}</div>
                </button>
              ))}
            </div>
          </section>

          <section className="glass rounded-xl p-4">
            <div className={cn(lbl, "flex items-center gap-1.5")}><History className="h-3 w-3" />Session history · {history.length}</div>
            {!history.length ? <p className="text-xs text-muted-foreground">Designs you generate this session stack up here. Click one to restore its canvas and outputs.</p> : (
              <div className="max-h-64 space-y-1.5 overflow-auto">
                {history.map((h) => (
                  <div key={h.id} className={cn("flex items-start gap-2 rounded-lg border px-2.5 py-2 transition", h.id === activeId ? "border-primary bg-primary/5" : "border-border hover:border-primary/40")}>
                    <button data-testid={`button-history-${h.id}`} className="min-w-0 flex-1 text-left" onClick={() => { setActiveId(h.id); setSelNode(null); setSelLink(null); }}>
                      <div className="truncate text-xs font-medium text-foreground">{h.result.cluster.name}</div>
                      <div className="line-clamp-1 text-[11px] text-muted-foreground">{h.prompt}</div>
                      <div className="mt-0.5 font-mono text-[9px] uppercase text-muted-foreground/70">{h.at} · {h.vendor} · {h.mode === "create_cluster" ? "new" : "redesign"}</div>
                    </button>
                    <button data-testid={`button-reuse-${h.id}`} title="Reuse prompt" onClick={() => setPrompt(h.prompt)} className="rounded p-1 text-muted-foreground hover:text-primary"><Copy className="h-3 w-3" /></button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Canvas */}
        <div className="space-y-4">
          <section className="glass overflow-hidden rounded-xl">
            <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
              <Layers className="h-3.5 w-3.5 text-muted-foreground" />
              <div className="flex rounded-lg border border-border bg-secondary/70 p-0.5">
                {LAYERS.map((l) => <button key={l} data-testid={`button-studio-layer-${l}`} onClick={() => setLayer(l)} className={cn("rounded-md px-2 py-1 font-mono text-[10px] uppercase tracking-wider", layer === l ? "bg-card text-primary shadow-xs font-semibold" : "text-muted-foreground hover:text-foreground")}>{l.replace("_", " ")}</button>)}
              </div>
              {active && <ExportBar clusterId={active.cluster.id} layer={layer} />}
            </div>
            <div className="relative h-[min(70vh,640px)]">
              {run.isPending ? <Synthesizing /> : active ? (
                <HDCanvas nodes={active.nodes} links={active.links} layer={layer} selectedNode={selNode} selectedLink={selLink} onSelectNode={setSelNode} onSelectLink={setSelLink} onMoveEnd={persistMove} testId="canvas-studio" />
              ) : <EmptyCanvas />}
              {(sel || link) && (
                <div className="rise glass absolute left-3 top-3 w-72 rounded-xl p-3" onPointerDown={(e) => e.stopPropagation()}>
                  <div className="mb-2 flex items-center justify-between"><span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{sel ? "Node inspector" : "Link inspector"}</span>
                    <button data-testid="button-close-studio-inspector" onClick={() => { setSelNode(null); setSelLink(null); }}><X className="h-3.5 w-3.5 text-muted-foreground" /></button></div>
                  {sel && <>
                    <div className="font-display text-base font-semibold text-foreground">{sel.hostname}</div>
                    <div className="mb-2 flex items-center gap-2"><StatusTag status={sel.status} /><span className="font-mono text-[10px]" style={{ color: `hsl(${roleOf(sel.role).c})` }}>{roleOf(sel.role).tag}</span></div>
                    {[["Vendor", `${sel.vendor} ${sel.model}`], ["Mgmt IP", sel.mgmtIp], ["ASN", sel.asn ?? "—"], ["Ports", sel.portCapacity], ["Layer", sel.layer]].map(([k, v]) => <KV key={String(k)} k={String(k)} v={String(v)} />)}
                    <div className="mt-2 flex items-center gap-2"><Meter pct={sel.utilizationPct} /><span className="font-mono text-[11px] tnum">{sel.utilizationPct.toFixed(1)}%</span></div>
                  </>}
                  {link && <>
                    <div className="font-mono text-xs text-foreground">{name(link.sourceNodeId)}:{link.sourcePort}</div>
                    <div className="mb-2 font-mono text-xs text-foreground">→ {name(link.targetNodeId)}:{link.targetPort}</div>
                    {[["Protocol", link.protocol], ["Speed", `${link.speedGbps} Gbps`], ["Latency", `${link.latencyUs} us`], ["Layer", link.layer]].map(([k, v]) => <KV key={k} k={k} v={v} />)}
                    <div className="mt-2 flex items-center gap-2"><Meter pct={link.utilizationPct} /><span className="font-mono text-[11px] tnum">{link.utilizationPct.toFixed(1)}%</span></div>
                  </>}
                </div>
              )}
            </div>
          </section>
          {active && <section className="glass rounded-xl p-4"><div className={lbl}>Design summary</div><p className="text-sm leading-relaxed text-foreground/85" data-testid="text-design-summary">{active.designSummary}</p></section>}
        </div>

        {/* Outputs */}
        <section className="glass flex min-h-[520px] flex-col overflow-hidden rounded-xl xl:col-span-2 2xl:col-span-1">
          <div className="flex flex-wrap border-b border-border">
            {([["config", "Config"], ["k8s", "K8s & Fabric"], ["telemetry", "Telemetry"], ["bom", "BOM"], ["trace", "Trace"]] as const).map(([k, l]) => (
              <button key={k} data-testid={`tab-${k}`} onClick={() => setTab(k)} className={cn("relative flex-1 px-2 py-3 font-mono text-[10px] uppercase tracking-wider transition", tab === k ? "text-primary font-semibold" : "text-muted-foreground hover:text-foreground")}>
                {l}{tab === k && <span className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-primary" />}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-auto p-4">
            {!active ? <p className="text-sm text-muted-foreground">{run.isPending ? "Compiling outputs..." : "Generated configuration, Kubernetes & fabric mapping, real-time uplink/downlink telemetry, hardware BOM, and agent trace appear here."}</p>
              : tab === "config" ? <ConfigView r={active} />
              : tab === "k8s" ? <FabricK8sMapper clusterId={active.cluster.id} clusterName={active.cluster.name} fabricType={active.cluster.fabricType} existingNodes={active.nodes} onNodesInjected={() => qc.invalidateQueries({ queryKey: getGetClusterTopologyQueryKey(active.cluster.id) })} />
              : tab === "telemetry" ? <RealtimeTelemetryPanel nodes={active.nodes} links={active.links} clusterName={active.cluster.name} />
              : tab === "bom" ? <BomView r={active} /> : <TraceView r={active} />}
          </div>
        </section>
      </div>
    </div>
  );
}

function KV({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between gap-2 border-b border-border/60 py-1 font-mono text-[11px]"><span className="uppercase text-muted-foreground">{k}</span><span className="truncate text-right text-foreground">{v}</span></div>;
}

function Synthesizing() {
  return (
    <div className="grid-bg flex h-full flex-col items-center justify-center gap-4">
      <div className="relative h-1 w-64 overflow-hidden rounded-full bg-secondary"><div className="scan absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-primary to-transparent" /></div>
      <div className="space-y-1 text-center font-mono text-[11px] text-primary">
        {["parsing intent", "sizing radix and tiers", "placing hardware", "routing optical links", "rendering vendor config"].map((s, i) => <div key={s} className="rise" style={{ animationDelay: `${i * 0.35}s` }}>&gt; {s}</div>)}
      </div>
    </div>
  );
}

function EmptyCanvas() {
  return (
    <div className="grid-bg flex h-full flex-col items-center justify-center px-6 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-primary/30 bg-primary/10 text-primary"><Cpu className="h-6 w-6" /></div>
      <div className="mt-4 font-display text-xl font-bold text-foreground">The canvas is waiting for intent</div>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">Pick a preset or write your own. The agent sizes tiers, places switches and pods, and wires every optical link right here.</p>
    </div>
  );
}

function ExportBar({ clusterId, layer }: { clusterId: number; layer: DiagramExportInputLayer }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const m = useExportClusterDiagram({
    mutation: {
      onSuccess: (res) => {
        const url = URL.createObjectURL(new Blob([res.content], { type: res.mimeType }));
        const a = document.createElement("a"); a.href = url; a.download = res.filename; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast({ title: `Exported ${res.filename}`, description: `${res.nodeCount} nodes · ${res.linkCount} links` });
        setBusy(null);
      },
      onError: () => { setBusy(null); toast({ title: "Export failed", variant: "destructive" }); },
    },
  });
  return (
    <div className="ml-auto flex flex-wrap gap-1.5">
      {FORMATS.map((f) => (
        <button key={f.f} data-testid={`button-studio-export-${f.f}`} disabled={m.isPending} onClick={() => { setBusy(f.f); m.mutate({ id: clusterId, data: { format: f.f, layer, includeTelemetry: true } }); }}
          className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.03] px-2 py-1 font-mono text-[10px] text-muted-foreground transition hover:border-primary/40 hover:text-primary disabled:opacity-50">
          <Download className={cn("h-3 w-3", busy === f.f && "animate-bounce")} />{f.name}
        </button>
      ))}
    </div>
  );
}

function ConfigView({ r }: { r: DesignStudioResult }) {
  const [copied, setCopied] = useState(false);
  const lines = useMemo(() => r.generatedConfig.split("\n"), [r.generatedConfig]);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {r.validationChecks.map((c, i) => <span key={i} data-testid={`badge-check-${i}`} className="inline-flex items-center gap-1 rounded-full border border-emerald-400/25 bg-emerald-400/[0.07] px-2 py-0.5 font-mono text-[10px] text-emerald-300"><ShieldCheck className="h-3 w-3" />{c}</span>)}
      </div>
      <div className="overflow-hidden rounded-lg border border-white/10 bg-[hsl(224_34%_3.5%)]">
        <div className="flex items-center justify-between border-b border-white/[0.06] px-3 py-1.5">
          <div className="flex gap-1.5"><span className="h-2 w-2 rounded-full bg-destructive/70" /><span className="h-2 w-2 rounded-full bg-[hsl(38_96%_58%)]/70" /><span className="h-2 w-2 rounded-full bg-emerald-400/70" /></div>
          <span className="font-mono text-[10px] text-muted-foreground">{r.cluster.name}.cfg · {lines.length} lines</span>
          <button data-testid="button-copy-config" onClick={() => { navigator.clipboard.writeText(r.generatedConfig); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="inline-flex items-center gap-1 font-mono text-[10px] text-muted-foreground hover:text-primary">
            {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}{copied ? "copied" : "copy"}
          </button>
        </div>
        <pre data-testid="text-generated-config" className="max-h-[60vh] overflow-auto py-2 font-mono text-[11.5px] leading-[1.65]">
          {lines.map((l, i) => {
            const t = l.trim();
            const tone = t.startsWith("!") || t.startsWith("#") || t.startsWith("//") ? "text-muted-foreground/60 italic" : /^(router|interface|vlan|qos|policy|class|hostname|ip|bgp|neighbor|address-family)/.test(t) ? "text-primary" : "text-foreground/85";
            return <div key={i} className="flex hover:bg-white/[0.03]"><span className="w-10 shrink-0 select-none pr-3 text-right text-muted-foreground/40">{i + 1}</span><span className={cn("whitespace-pre pr-4", tone)}>{l || " "}</span></div>;
          })}
        </pre>
      </div>
    </div>
  );
}

function BomView({ r }: { r: DesignStudioResult }) {
  const groups = useMemo(() => {
    const m = new Map<string, typeof r.bom>();
    r.bom.forEach((b) => m.set(b.category, [...(m.get(b.category) ?? []), b]));
    return [...m.entries()];
  }, [r]);
  const total = r.bom.reduce((s, b) => s + b.quantity, 0);
  if (!r.bom.length) return <p className="text-sm text-muted-foreground">No hardware lines returned for this design.</p>;
  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between"><span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{r.bom.length} line items</span><span className="font-display text-2xl font-bold tnum text-foreground">{total.toLocaleString()}<span className="ml-1 font-mono text-[10px] text-muted-foreground">units</span></span></div>
      {groups.map(([cat, items]) => (
        <div key={cat}>
          <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-primary">{cat}</div>
          <div className="space-y-1.5">
            {items.map((b, i) => (
              <div key={i} data-testid={`row-bom-${cat}-${i}`} className="flex items-center gap-3 rounded-lg border border-border bg-secondary/40 px-3 py-2">
                <div className="min-w-0 flex-1"><div className="truncate text-[13px] font-medium text-foreground">{b.item}</div><div className="truncate font-mono text-[10px] text-muted-foreground">{b.spec}</div></div>
                <div className="font-display text-lg font-bold tnum text-primary">×{b.quantity.toLocaleString()}</div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function TraceView({ r }: { r: DesignStudioResult }) {
  const total = r.run.steps.reduce((s, x) => s + x.durationMs, 0);
  return (
    <div>
      <div className="mb-3 flex items-center justify-between"><div><div className="text-sm font-medium text-foreground">{r.run.title}</div><div className="font-mono text-[10px] text-muted-foreground">{r.run.agentType}</div></div><StatusTag status={r.run.status} /></div>
      <ol className="relative space-y-3 border-l border-border pl-5">
        {r.run.steps.map((s) => (
          <li key={s.step} className="rise relative" style={{ animationDelay: `${s.step * 0.06}s` }} data-testid={`trace-step-${s.step}`}>
            <span className={cn("absolute -left-[25px] top-1 flex h-2.5 w-2.5 rounded-full ring-4 ring-card", ["failed", "error"].includes(s.status) ? "bg-destructive" : "bg-primary")} />
            <div className="flex items-center justify-between gap-2"><span className="text-[13px] font-medium text-foreground"><span className="mr-1.5 font-mono text-[10px] text-muted-foreground">{String(s.step).padStart(2, "0")}</span>{s.action}</span><span className="flex items-center gap-1 font-mono text-[10px] text-muted-foreground"><Clock className="h-3 w-3" />{s.durationMs}ms</span></div>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{s.detail}</p>
          </li>
        ))}
      </ol>
      <div className="mt-4 border-t border-border pt-2 text-right font-mono text-[10px] text-muted-foreground">total {(total / 1000).toFixed(2)}s · {r.run.summary}</div>
    </div>
  );
}
