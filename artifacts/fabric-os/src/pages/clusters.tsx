import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Boxes, Cpu, Plus, Sparkles, Trash2, Copy } from "lucide-react";
import {
  useListClusters, getListClustersQueryKey, useCreateCluster, useGetCluster, getGetClusterQueryKey, useUpdateCluster, useDeleteCluster,
  useTriggerConfigSynthesis, getGetDashboardSummaryQueryKey, getListAgentRunsQueryKey,
} from "@workspace/api-client-react";
import type { ConfigSynthesisResult } from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { PageHeader, Panel, Bone, ErrorState, EmptyState, StatusTag, LevelPips, Meter, btn, field, lbl, ago } from "@/components/kit";
import { cn } from "@/lib/utils";

const VENDORS = [
  { v: "juniper_junos", label: "Juniper Junos Evolved · Apstra EVPN", proto: "juniper_evpn" },
  { v: "microsoft_azure", label: "Microsoft Azure · Managed Fabric / SONiC", proto: "azure_mnf" },
  { v: "arista_eos", label: "Arista EOS · BGP-EVPN", proto: "bgp_evpn" },
  { v: "nvidia_ufm", label: "NVIDIA UFM · InfiniBand", proto: "infiniband" },
  { v: "cisco_nxos", label: "Cisco NX-OS · RoCEv2 PFC/ECN", proto: "rocev2" },
  { v: "sonic", label: "SONiC · RoCEv2", proto: "rocev2" },
];

export default function Clusters() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const list = useListClusters();
  const [sel, setSel] = useState<number>(0);
  const [create, setCreate] = useState(false);
  useEffect(() => { if (!sel && list.data?.length) setSel(list.data[0].id); }, [list.data, sel]);
  const detail = useGetCluster(sel, { query: { enabled: !!sel, queryKey: getGetClusterQueryKey(sel) } });
  const inv = () => {
    qc.invalidateQueries({ queryKey: getListClustersQueryKey() });
    qc.invalidateQueries({ queryKey: getGetClusterQueryKey(sel) });
    qc.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
  };
  const update = useUpdateCluster({ mutation: { onSuccess: () => inv() } });
  const del = useDeleteCluster({ mutation: { onSuccess: () => { setSel(0); inv(); toast({ title: "Cluster decommissioned" }); } } });
  const [confirmDel, setConfirmDel] = useState(false);
  useEffect(() => setConfirmDel(false), [sel]);

  const c = detail.data;
  return (
    <div>
      <PageHeader code="03 / INVENTORY" title="Clusters & Intent Synthesis" sub="Onboard accelerator fabrics, set how much the agents may act on their own, and compile intent into vendor configs."
        actions={<button data-testid="button-onboard" className={btn.amber} onClick={() => setCreate(true)}><Plus className="h-4 w-4" />Onboard cluster</button>} />
      {list.isLoading ? <Bone className="h-96" /> : list.isError ? <ErrorState what="clusters" onRetry={() => list.refetch()} /> : !list.data?.length ? (
        <EmptyState icon={<Boxes className="h-5 w-5" />} title="No clusters onboarded" body="Register your first H100 SuperPod or TPU v5p slice to begin autonomous mapping." action={<button className={btn.amber} onClick={() => setCreate(true)}>Onboard cluster</button>} />
      ) : (
        <div className="grid gap-4 xl:grid-cols-[400px_1fr]">
          <div className="space-y-2">
            {list.data.map((x) => (
              <button key={x.id} data-testid={`card-cluster-${x.id}`} onClick={() => setSel(x.id)} className={cn("w-full rounded-md border bg-card p-3 text-left transition", sel === x.id ? "border-accent ring-2 ring-accent/20" : "border-card-border hover:border-accent/50")}>
                <div className="flex items-center justify-between gap-2"><span className="font-display font-semibold">{x.name}</span><StatusTag status={x.status} /></div>
                <div className="mt-1 font-mono text-[11px] text-muted-foreground">{x.datacenter} · {x.acceleratorType} x{x.acceleratorCount.toLocaleString()} · {x.fabricType}</div>
                <div className="mt-2 flex items-center gap-3"><LevelPips level={x.autonomyLevel} /><Meter pct={x.healthScore} className="flex-1" /><span className="font-mono text-[11px] tnum">{x.healthScore.toFixed(1)}</span></div>
              </button>
            ))}
          </div>
          <div className="space-y-4">
            {detail.isLoading || !c ? <Bone className="h-96" /> : (
              <>
                <Panel title="Cluster profile" right={confirmDel ? <button data-testid="button-confirm-delete" className={btn.danger} disabled={del.isPending} onClick={() => del.mutate({ id: c.id })}>Confirm delete</button> : <button data-testid="button-delete-cluster" className={btn.danger} onClick={() => setConfirmDel(true)}><Trash2 className="h-3.5 w-3.5" /></button>}>
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="font-display text-2xl font-semibold" data-testid="text-cluster-name">{c.name}</div>
                      <div className="font-mono text-xs text-muted-foreground">{c.topologyArchitecture} · {c.bandwidthTbps} Tbps bisection · mapped {ago(c.lastMappedAt)}</div>
                    </div>
                    <select data-testid="select-cluster-status" className={cn(field, "w-auto py-1 text-xs")} value={c.status} onChange={(e) => update.mutate({ id: c.id, data: { status: e.target.value } })}>
                      {Array.from(new Set([c.status, "healthy", "degraded", "maintenance", "provisioning"])).map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3 font-mono text-xs md:grid-cols-4">
                    {[["Accelerators", c.acceleratorCount.toLocaleString()], ["Nodes", c.nodeCount], ["Links", c.linkCount], ["Health", c.healthScore.toFixed(1)]].map(([k, v]) => (
                      <div key={k as string} className="rounded-sm bg-secondary/60 px-3 py-2"><div className="text-[10px] uppercase text-muted-foreground">{k}</div><div className="font-display text-xl tnum">{v}</div></div>
                    ))}
                  </div>
                  <div className="mt-5">
                    <div className={lbl}>Autonomy maturity level</div>
                    <div className="grid grid-cols-6 gap-1">
                      {[0, 1, 2, 3, 4, 5].map((l) => (
                        <button key={l} data-testid={`button-level-${l}`} disabled={update.isPending} onClick={() => update.mutate({ id: c.id, data: { autonomyLevel: l } }, { onSuccess: () => toast({ title: `Autonomy set to L${l}` }) })}
                          className={cn("rounded-sm border py-2 font-mono text-xs font-semibold transition active:scale-95", l === c.autonomyLevel ? "border-primary bg-primary text-primary-foreground" : l < c.autonomyLevel ? "border-accent/40 bg-accent/10 text-accent" : "border-border hover:bg-secondary")}>
                          L{l}
                        </button>
                      ))}
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-muted-foreground">{["Manual operations", "Assisted discovery", "Partial automation", "Conditional autonomy", "High autonomy", "Full closed-loop autonomy"][c.autonomyLevel]}</div>
                  </div>
                </Panel>
                <Synthesizer clusterId={c.id} defaultIntent={c.intentPolicy} existing={c.generatedConfig} onDone={inv} />
              </>
            )}
          </div>
        </div>
      )}
      <CreateClusterDialog open={create} onOpenChange={setCreate} onCreated={(id) => { inv(); setSel(id); }} />
    </div>
  );
}

function Synthesizer({ clusterId, defaultIntent, existing, onDone }: { clusterId: number; defaultIntent: string; existing: string; onDone: () => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [intent, setIntent] = useState(defaultIntent);
  const [vendor, setVendor] = useState(VENDORS[0].v);
  const [res, setRes] = useState<ConfigSynthesisResult | null>(null);
  useEffect(() => { setIntent(defaultIntent); setRes(null); }, [clusterId, defaultIntent]);
  const m = useTriggerConfigSynthesis({ mutation: { onSuccess: (r) => { setRes(r); onDone(); qc.invalidateQueries({ queryKey: getListAgentRunsQueryKey() }); toast({ title: "Config synthesized", description: `${r.validationChecks.length} validation checks passed` }); } } });
  const cfg = res?.generatedConfig ?? existing;
  return (
    <Panel title="Intent-based config synthesizer" right={<Sparkles className="h-4 w-4 text-[hsl(46_96%_48%)]" />}>
      <div className="grid gap-3 md:grid-cols-[1fr_240px]">
        <div><label className={lbl}>Intent</label><textarea data-testid="input-intent" rows={3} className={field} value={intent} onChange={(e) => setIntent(e.target.value)} placeholder="Lossless RoCEv2 for 2,048 H100s, ECN at 150KB, PFC priority 3, no oversubscription between rails" /></div>
        <div className="flex flex-col gap-2"><label className={lbl}>Vendor target</label>
          <select data-testid="select-vendor" className={field} value={vendor} onChange={(e) => setVendor(e.target.value)}>{VENDORS.map((v) => <option key={v.v} value={v.v}>{v.label}</option>)}</select>
          <button data-testid="button-synthesize" className={btn.primary} disabled={m.isPending || intent.length < 5} onClick={() => m.mutate({ data: { clusterId, intent, fabricProtocol: VENDORS.find((v) => v.v === vendor)!.proto, vendorTarget: vendor } })}><Cpu className="h-4 w-4" />{m.isPending ? "Compiling..." : "Synthesize"}</button>
        </div>
      </div>
      {res && <div className="mt-3 flex flex-wrap gap-1.5">{res.validationChecks.map((v, i) => <span key={i} className="rounded-sm bg-emerald-600/10 px-2 py-0.5 font-mono text-[10px] text-emerald-700">PASS {v}</span>)}</div>}
      {m.isPending ? <Bone className="mt-3 h-56" /> : cfg ? (
        <div className="relative mt-3">
          <button data-testid="button-copy-config" className="absolute right-2 top-2 rounded-sm bg-sidebar-accent p-1.5 text-sidebar-foreground hover:text-white" onClick={() => { navigator.clipboard.writeText(cfg); toast({ title: "Config copied" }); }}><Copy className="h-3.5 w-3.5" /></button>
          <pre data-testid="text-generated-config" className="max-h-96 overflow-auto rounded-sm bg-sidebar p-4 font-mono text-[11.5px] leading-relaxed text-[hsl(184_50%_80%)]">{cfg}</pre>
        </div>
      ) : <div className="mt-3 rounded-sm border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No config compiled yet. Describe the intent and pick a target.</div>}
    </Panel>
  );
}

function CreateClusterDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (v: boolean) => void; onCreated: (id: number) => void }) {
  const { toast } = useToast();
  const init = { name: "", datacenter: "", acceleratorType: "NVIDIA H100", acceleratorCount: "1024", fabricType: "InfiniBand NDR", topologyArchitecture: "Rail-optimized Fat-Tree", autonomyLevel: "2", bandwidthTbps: "51.2", intentPolicy: "" };
  const [f, setF] = useState(init);
  const m = useCreateCluster({ mutation: { onSuccess: (c) => { onCreated(c.id); onOpenChange(false); setF(init); toast({ title: `${c.name} onboarded` }); } } });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader><DialogTitle className="font-display">Onboard accelerator cluster</DialogTitle></DialogHeader>
        <form className="grid grid-cols-2 gap-3" onSubmit={(e) => { e.preventDefault(); m.mutate({ data: { name: f.name, datacenter: f.datacenter, acceleratorType: f.acceleratorType, acceleratorCount: Number(f.acceleratorCount), fabricType: f.fabricType, topologyArchitecture: f.topologyArchitecture, autonomyLevel: Number(f.autonomyLevel), bandwidthTbps: Number(f.bandwidthTbps), intentPolicy: f.intentPolicy || undefined } }); }}>
          <div><label className={lbl}>Name</label><input required minLength={2} data-testid="input-cluster-name" className={field} value={f.name} onChange={set("name")} placeholder="Halvorsen-B200-East" /></div>
          <div><label className={lbl}>Datacenter</label><input required data-testid="input-datacenter" className={field} value={f.datacenter} onChange={set("datacenter")} placeholder="QTS Ashburn DC-7" /></div>
          <div><label className={lbl}>Accelerator</label><select className={field} value={f.acceleratorType} onChange={set("acceleratorType")}>{["NVIDIA H100", "NVIDIA H200", "NVIDIA B200", "NVIDIA GB200", "Google TPU v5p", "Google TPU v6e"].map((x) => <option key={x}>{x}</option>)}</select></div>
          <div><label className={lbl}>Count</label><input type="number" min={1} required className={field} value={f.acceleratorCount} onChange={set("acceleratorCount")} /></div>
          <div><label className={lbl}>Fabric</label><select className={field} value={f.fabricType} onChange={set("fabricType")}>{["InfiniBand NDR", "InfiniBand XDR", "Juniper Apstra 800G RoCEv2", "Azure Managed Network Fabric", "RoCEv2", "TPU ICI 3D Torus", "Spectrum-X Ethernet"].map((x) => <option key={x}>{x}</option>)}</select></div>
          <div><label className={lbl}>Architecture</label><select className={field} value={f.topologyArchitecture} onChange={set("topologyArchitecture")}>{["Rail-optimized Fat-Tree", "3-Tier Clos", "Dragonfly+", "3D Torus", "Leaf-Spine"].map((x) => <option key={x}>{x}</option>)}</select></div>
          <div><label className={lbl}>Autonomy</label><select className={field} value={f.autonomyLevel} onChange={set("autonomyLevel")}>{[0, 1, 2, 3, 4, 5].map((x) => <option key={x} value={x}>L{x}</option>)}</select></div>
          <div><label className={lbl}>Bandwidth Tbps</label><input type="number" step="0.1" className={field} value={f.bandwidthTbps} onChange={set("bandwidthTbps")} /></div>
          <div className="col-span-2"><label className={lbl}>Intent policy</label><textarea rows={2} className={field} value={f.intentPolicy} onChange={set("intentPolicy")} /></div>
          <button data-testid="button-submit-cluster" className={cn(btn.amber, "col-span-2")} disabled={m.isPending}>{m.isPending ? "Onboarding..." : "Onboard"}</button>
          {m.isError && <div className="col-span-2 text-xs text-destructive">Could not onboard cluster.</div>}
        </form>
      </DialogContent>
    </Dialog>
  );
}
