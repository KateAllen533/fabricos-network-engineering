import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Download, FileCode2, Layers, Link2, Plus, Radar, Trash2, X, Network } from "lucide-react";
import {
  useListClusters, useGetClusterTopology, getGetClusterTopologyQueryKey, getListClustersQueryKey, getGetDashboardSummaryQueryKey, getListAgentRunsQueryKey,
  useCreateTopologyNode, useUpdateTopologyNode, useDeleteTopologyNode, useCreateTopologyLink, useDeleteTopologyLink,
  useExportClusterDiagram, useTriggerDiscoveryAgent,
} from "@workspace/api-client-react";
import type { DiagramExportResult, TopologyLink, TopologyNode, DiagramExportInputFormat, DiagramExportInputLayer } from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { PageHeader, Panel, Bone, ErrorState, EmptyState, StatusTag, Meter, btn, field, lbl } from "@/components/kit";
import { cn } from "@/lib/utils";
import { HDCanvas } from "@/components/hd-canvas";
import { FabricK8sMapper } from "@/components/fabric-k8s-mapper";
import { RealtimeTelemetryPanel } from "@/components/realtime-telemetry";

const LAYERS: DiagramExportInputLayer[] = ["all", "physical", "roce_ib", "bgp_evpn", "kubernetes", "management"];
const FORMATS: { f: DiagramExportInputFormat; name: string; ext: string }[] = [
  { f: "drawio", name: "Draw.io", ext: ".drawio" },
  { f: "visio", name: "Visio", ext: ".vdx" },
  { f: "figma_svg", name: "Figma SVG", ext: ".svg" },
  { f: "figma_json", name: "Figma JSON", ext: ".json" },
];
const PROTOCOLS = ["LLDP", "BGP-LS", "gNMI", "InfiniBand SM", "RoCEv2 Telemetry", "SNMP"];

export default function Topology() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const clusters = useListClusters();
  const [clusterId, setClusterId] = useState<number>(() => {
    const cid = Number(new URLSearchParams(window.location.search).get("clusterId"));
    return cid && !Number.isNaN(cid) ? cid : 0;
  });
  useEffect(() => {
    if (!clusterId && clusters.data?.length) setClusterId(clusters.data[0].id);
  }, [clusters.data, clusterId]);

  const topo = useGetClusterTopology(clusterId, { query: { enabled: !!clusterId, queryKey: getGetClusterTopologyQueryKey(clusterId) } });
  const [layer, setLayer] = useState<DiagramExportInputLayer>("all");
  const [selected, setSelected] = useState<number | null>(null);
  const [selLink, setSelLink] = useState<number | null>(null);
  const [flash, setFlash] = useState<Set<number>>(new Set());
  const [addNode, setAddNode] = useState(false);
  const [addLink, setAddLink] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [discOpen, setDiscOpen] = useState(false);
  const [k8sMapOpen, setK8sMapOpen] = useState(false);

  useEffect(() => { setSelected(null); setSelLink(null); }, [clusterId]);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: getGetClusterTopologyQueryKey(clusterId) });
    qc.invalidateQueries({ queryKey: getListClustersQueryKey() });
    qc.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
  };
  const updateNode = useUpdateTopologyNode();
  const deleteNode = useDeleteTopologyNode({ mutation: { onSuccess: () => { setSelected(null); invalidate(); toast({ title: "Node decommissioned from map" }); } } });
  const deleteLink = useDeleteTopologyLink({ mutation: { onSuccess: () => { setSelLink(null); invalidate(); toast({ title: "Link removed" }); } } });
  const updateRef = useRef(updateNode.mutate);
  updateRef.current = updateNode.mutate;

  const nodes = topo.data?.nodes ?? [];
  const links = topo.data?.links ?? [];
  const nodeById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const box = useMemo(() => {
    if (!nodes.length) return { x: 0, y: 0, w: 1000, h: 600 };
    const xs = nodes.map((n) => n.posX), ys = nodes.map((n) => n.posY);
    const minX = Math.min(...xs) - 120, minY = Math.min(...ys) - 90;
    return { x: minX, y: minY, w: Math.max(...xs) - minX + 120, h: Math.max(...ys) - minY + 90 };
  }, [nodes]);


  const sel = selected != null ? nodeById.get(selected) : undefined;
  const link = selLink != null ? links.find((l) => l.id === selLink) : undefined;

  return (
    <div>
      <PageHeader code="02 / MAPPING STUDIO" title="Network Mapping Studio" sub="Drag to reposition. Positions persist to the topology store and flow into every export."
        actions={<>
          <select data-testid="select-cluster" className={cn(field, "w-auto min-w-[220px] py-1.5 font-mono text-xs")} value={clusterId || ""} onChange={(e) => setClusterId(Number(e.target.value))}>
            {(clusters.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name} · {c.datacenter}</option>)}
          </select>
          <button data-testid="button-discover" className={btn.amber} disabled={!clusterId} onClick={() => setDiscOpen(true)}><Radar className="h-4 w-4" />Discover live</button>
          <button data-testid="button-export" className={btn.primary} disabled={!clusterId} onClick={() => setExportOpen(true)}><Download className="h-4 w-4" />Export diagram</button>
        </>} />

      {clusters.isLoading ? <Bone className="h-[560px]" /> : clusters.isError ? <ErrorState what="cluster list" onRetry={() => clusters.refetch()} /> : !clusters.data?.length ? (
        <EmptyState icon={<Network className="h-5 w-5" />} title="No fabrics to map" body="Onboard a GPU or TPU cluster first, then the discovery agent can trace its links." />
      ) : (
        <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
          <div className="glass overflow-hidden rounded-xl">
            <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
              <div className="flex rounded-lg border border-border bg-secondary/70 p-0.5">
                {LAYERS.map((l) => (
                  <button key={l} data-testid={`button-layer-${l}`} onClick={() => setLayer(l)} className={cn("rounded-md px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider transition", layer === l ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
                    {l.replace("_", " ")}
                  </button>
                ))}
              </div>
              <div className="ml-auto flex flex-wrap gap-2">
                <button data-testid="button-k8s-fabric-map" className={btn.amber} onClick={() => setK8sMapOpen(true)}><Layers className="h-3.5 w-3.5" />Fabric & K8s Map</button>
                <button data-testid="button-add-node" className={btn.ghost} onClick={() => setAddNode(true)}><Plus className="h-3.5 w-3.5" />Node</button>
                <button data-testid="button-add-link" className={btn.ghost} disabled={nodes.length < 2} onClick={() => setAddLink(true)}><Link2 className="h-3.5 w-3.5" />Link</button>
              </div>
            </div>
            {topo.isLoading ? <Bone className="m-4 h-[520px]" /> : topo.isError ? <div className="p-4"><ErrorState what="topology" onRetry={() => topo.refetch()} /></div> : !nodes.length ? (
              <div className="p-4"><EmptyState icon={<Radar className="h-5 w-5" />} title="Unmapped fabric" body="No nodes yet. Run the discovery agent to sweep LLDP and BGP-LS, or place nodes manually." action={<button className={btn.amber} onClick={() => setDiscOpen(true)}>Start discovery</button>} /></div>
            ) : (
              <>
                <HDCanvas nodes={nodes} links={links} layer={layer} selectedNode={selected} selectedLink={selLink} onSelectNode={setSelected} onSelectLink={setSelLink} flash={flash} className="h-[min(72vh,680px)]"
                  onMoveEnd={(id, x, y) => updateRef.current({ id, data: { posX: x, posY: y } }, { onSuccess: () => qc.invalidateQueries({ queryKey: getGetClusterTopologyQueryKey(clusterId) }) })} /></>
            )}
          </div>

          <div className="space-y-4">
            {topo.data && (
              <Panel title="Fabric telemetry">
                <div className="grid grid-cols-2 gap-3 font-mono text-xs">
                  <div><div className="text-muted-foreground">NODES</div><div className="font-display text-xl tnum" data-testid="text-node-count">{topo.data.stats.nodeCount}</div></div>
                  <div><div className="text-muted-foreground">LINKS</div><div className="font-display text-xl tnum">{topo.data.stats.linkCount}</div></div>
                  <div><div className="text-muted-foreground">CAPACITY</div><div className="font-display text-xl tnum">{(topo.data.stats.totalCapacityGbps / 1000).toFixed(1)}<span className="text-xs"> Tbps</span></div></div>
                  <div><div className="text-muted-foreground">AVG LAT</div><div className="font-display text-xl tnum">{topo.data.stats.avgLatencyUs.toFixed(2)}<span className="text-xs"> us</span></div></div>
                </div>
                {topo.data.stats.degradedLinks > 0 && <div className="mt-3 rounded-sm bg-destructive/10 px-2 py-1 font-mono text-[11px] text-destructive">{topo.data.stats.degradedLinks} degraded links</div>}
              </Panel>
            )}
            {sel ? <NodeInspector node={sel} onClose={() => setSelected(null)} onStatus={(s) => updateNode.mutate({ id: sel.id, data: { status: s } }, { onSuccess: invalidate })} onDelete={() => deleteNode.mutate({ id: sel.id })} deleting={deleteNode.isPending} links={links.filter((l) => l.sourceNodeId === sel.id || l.targetNodeId === sel.id)} nodeById={nodeById} />
              : link ? <LinkInspector link={link} nodeById={nodeById} onClose={() => setSelLink(null)} onDelete={() => deleteLink.mutate({ id: link.id })} deleting={deleteLink.isPending} />
              : <Panel title="Inspector"><p className="text-sm text-muted-foreground">Select a node or link on the canvas to inspect ports, ASN, utilization, and discovery provenance.</p></Panel>}
          </div>
        </div>
      )}

      {topo.data && nodes.length > 0 && (
        <div className="mt-4">
          <Panel title="Spine-Leaf Uplink / Downlink & Real-Time Telemetry Analysis">
            <RealtimeTelemetryPanel nodes={nodes} links={links} clusterName={topo.data.cluster.name} />
          </Panel>
        </div>
      )}

      {clusterId > 0 && <>
        <AddNodeDialog open={addNode} onOpenChange={setAddNode} clusterId={clusterId} center={{ x: box.x + box.w / 2, y: box.y + box.h / 2 }} onDone={invalidate} />
        <AddLinkDialog open={addLink} onOpenChange={setAddLink} clusterId={clusterId} nodes={nodes} onDone={invalidate} />
        <ExportDialog open={exportOpen} onOpenChange={setExportOpen} clusterId={clusterId} initialLayer={layer} />
        <DiscoveryDialog open={discOpen} onOpenChange={setDiscOpen} clusterId={clusterId} onDone={(ids) => { invalidate(); qc.invalidateQueries({ queryKey: getListAgentRunsQueryKey() }); setFlash(new Set(ids)); setTimeout(() => setFlash(new Set()), 6000); }} />
        <Dialog open={k8sMapOpen} onOpenChange={setK8sMapOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader><DialogTitle className="font-display">Fabric & Kubernetes Container Configuration Mapping</DialogTitle></DialogHeader>
            <FabricK8sMapper
              clusterId={clusterId}
              clusterName={topo.data?.cluster.name}
              fabricType={topo.data?.cluster.fabricType}
              existingNodes={nodes}
              onNodesInjected={() => { invalidate(); setK8sMapOpen(false); }}
            />
          </DialogContent>
        </Dialog>
      </>}
    </div>
  );
}

function Row({ k, v }: { k: string; v: ReactNode }) {
  return <div className="flex justify-between gap-2 border-b border-border/60 py-1 text-xs"><span className="font-mono uppercase text-muted-foreground">{k}</span><span className="truncate text-right font-mono">{v}</span></div>;
}

function NodeInspector({ node, onClose, onStatus, onDelete, deleting, links, nodeById }: { node: TopologyNode; onClose: () => void; onStatus: (s: string) => void; onDelete: () => void; deleting: boolean; links: TopologyLink[]; nodeById: Map<number, TopologyNode> }) {
  const [confirm, setConfirm] = useState(false);
  return (
    <Panel title="Node" right={<button onClick={onClose} data-testid="button-close-inspector"><X className="h-4 w-4" /></button>} className="rise">
      <div className="font-display text-lg font-semibold" data-testid="text-node-hostname">{node.hostname}</div>
      <div className="mb-2 flex items-center gap-2"><StatusTag status={node.status} /><span className="font-mono text-[11px] text-muted-foreground">{node.role}</span></div>
      <Row k="Vendor" v={`${node.vendor} ${node.model}`} /><Row k="Mgmt IP" v={node.mgmtIp} /><Row k="ASN" v={node.asn ?? "—"} /><Row k="Ports" v={node.portCapacity} /><Row k="Layer" v={node.layer} /><Row k="Found via" v={node.discoveredVia} />
      <div className="mt-2 flex items-center gap-2 text-xs"><span className="font-mono text-muted-foreground">UTIL</span><Meter pct={node.utilizationPct} /><span className="font-mono tnum">{node.utilizationPct.toFixed(1)}%</span></div>
      <div className="mt-3 font-mono text-[10px] uppercase text-muted-foreground">Adjacencies · {links.length}</div>
      <div className="max-h-28 overflow-auto">{links.map((l) => { const o = nodeById.get(l.sourceNodeId === node.id ? l.targetNodeId : l.sourceNodeId); return <div key={l.id} className="font-mono text-[11px]">{l.sourceNodeId === node.id ? l.sourcePort : l.targetPort} → {o?.hostname} · {l.speedGbps}G</div>; })}</div>
      <div className="mt-3 flex flex-wrap gap-2">
        <select data-testid="select-node-status" className={cn(field, "w-auto py-1 text-xs")} value={node.status} onChange={(e) => onStatus(e.target.value)}>
          {["healthy", "degraded", "down", "maintenance"].map((s) => <option key={s}>{s}</option>)}
        </select>
        {confirm ? <button data-testid="button-confirm-delete-node" className={btn.danger} disabled={deleting} onClick={onDelete}>Confirm remove</button> : <button data-testid="button-delete-node" className={btn.danger} onClick={() => setConfirm(true)}><Trash2 className="h-3.5 w-3.5" />Remove</button>}
      </div>
    </Panel>
  );
}

function LinkInspector({ link, nodeById, onClose, onDelete, deleting }: { link: TopologyLink; nodeById: Map<number, TopologyNode>; onClose: () => void; onDelete: () => void; deleting: boolean }) {
  return (
    <Panel title="Link" right={<button onClick={onClose}><X className="h-4 w-4" /></button>} className="rise">
      <div className="font-mono text-sm">{nodeById.get(link.sourceNodeId)?.hostname}:{link.sourcePort}</div>
      <div className="font-mono text-sm">→ {nodeById.get(link.targetNodeId)?.hostname}:{link.targetPort}</div>
      <div className="my-2"><StatusTag status={link.status} /></div>
      <Row k="Protocol" v={link.protocol} /><Row k="Speed" v={`${link.speedGbps} Gbps`} /><Row k="Latency" v={`${link.latencyUs} us`} /><Row k="Layer" v={link.layer} />
      <div className="mt-2 flex items-center gap-2 text-xs"><Meter pct={link.utilizationPct} /><span className="font-mono">{link.utilizationPct.toFixed(1)}%</span></div>
      <button data-testid="button-delete-link" className={cn(btn.danger, "mt-3")} disabled={deleting} onClick={onDelete}><Trash2 className="h-3.5 w-3.5" />Remove link</button>
    </Panel>
  );
}

function AddNodeDialog({ open, onOpenChange, clusterId, center, onDone }: { open: boolean; onOpenChange: (v: boolean) => void; clusterId: number; center: { x: number; y: number }; onDone: () => void }) {
  const { toast } = useToast();
  const [f, setF] = useState({ hostname: "", role: "leaf", vendor: "Arista", model: "7060X5", layer: "physical", mgmtIp: "10.40.0.", asn: "", portCapacity: "64x400G" });
  const m = useCreateTopologyNode({ mutation: { onSuccess: (n) => { onDone(); onOpenChange(false); toast({ title: `${n.hostname} placed on map` }); } } });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle className="font-display">Place network node</DialogTitle></DialogHeader>
        <form className="grid grid-cols-2 gap-3" onSubmit={(e) => { e.preventDefault(); m.mutate({ id: clusterId, data: { ...f, asn: f.asn ? Number(f.asn) : null, posX: Math.round(center.x), posY: Math.round(center.y), discoveredVia: "manual" } }); }}>
          <div className="col-span-2"><label className={lbl}>Hostname</label><input required data-testid="input-hostname" className={field} value={f.hostname} onChange={set("hostname")} placeholder="leaf-r14-a" /></div>
          <div><label className={lbl}>Role</label><select data-testid="select-role" className={field} value={f.role} onChange={set("role")}>{["spine", "leaf", "gpu_superpod", "tpu_pod", "optical_switch", "border_gateway", "database", "kubernetes"].map((r) => <option key={r}>{r}</option>)}</select></div>
          <div><label className={lbl}>Layer</label><select className={field} value={f.layer} onChange={set("layer")}>{LAYERS.slice(1).map((r) => <option key={r}>{r}</option>)}</select></div>
          <div><label className={lbl}>Vendor</label><input className={field} value={f.vendor} onChange={set("vendor")} /></div>
          <div><label className={lbl}>Model</label><input className={field} value={f.model} onChange={set("model")} /></div>
          <div><label className={lbl}>Mgmt IP</label><input required className={field} value={f.mgmtIp} onChange={set("mgmtIp")} /></div>
          <div><label className={lbl}>ASN</label><input className={field} value={f.asn} onChange={set("asn")} placeholder="65101" inputMode="numeric" /></div>
          <div className="col-span-2"><label className={lbl}>Port capacity</label><input className={field} value={f.portCapacity} onChange={set("portCapacity")} /></div>
          <button data-testid="button-submit-node" className={cn(btn.primary, "col-span-2")} disabled={m.isPending}>{m.isPending ? "Placing..." : "Place node"}</button>
          {m.isError && <div className="col-span-2 text-xs text-destructive">Could not create node.</div>}
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AddLinkDialog({ open, onOpenChange, clusterId, nodes, onDone }: { open: boolean; onOpenChange: (v: boolean) => void; clusterId: number; nodes: TopologyNode[]; onDone: () => void }) {
  const { toast } = useToast();
  const [f, setF] = useState({ sourceNodeId: "", targetNodeId: "", sourcePort: "Ethernet1/1", targetPort: "Ethernet1/1", protocol: "RoCEv2", speedGbps: "400", latencyUs: "0.6", layer: "roce_ib" });
  const m = useCreateTopologyLink({ mutation: { onSuccess: () => { onDone(); onOpenChange(false); toast({ title: "Link mapped" }); } } });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle className="font-display">Patch a link</DialogTitle></DialogHeader>
        <form className="grid grid-cols-2 gap-3" onSubmit={(e) => { e.preventDefault(); if (!f.sourceNodeId || !f.targetNodeId || f.sourceNodeId === f.targetNodeId) return; m.mutate({ id: clusterId, data: { sourceNodeId: Number(f.sourceNodeId), targetNodeId: Number(f.targetNodeId), sourcePort: f.sourcePort, targetPort: f.targetPort, protocol: f.protocol, speedGbps: Number(f.speedGbps), latencyUs: Number(f.latencyUs), layer: f.layer } }); }}>
          <div><label className={lbl}>Source</label><select required data-testid="select-source" className={field} value={f.sourceNodeId} onChange={set("sourceNodeId")}><option value="">—</option>{nodes.map((n) => <option key={n.id} value={n.id}>{n.hostname}</option>)}</select></div>
          <div><label className={lbl}>Target</label><select required data-testid="select-target" className={field} value={f.targetNodeId} onChange={set("targetNodeId")}><option value="">—</option>{nodes.map((n) => <option key={n.id} value={n.id}>{n.hostname}</option>)}</select></div>
          <div><label className={lbl}>Source port</label><input className={field} value={f.sourcePort} onChange={set("sourcePort")} /></div>
          <div><label className={lbl}>Target port</label><input className={field} value={f.targetPort} onChange={set("targetPort")} /></div>
          <div><label className={lbl}>Protocol</label><select className={field} value={f.protocol} onChange={set("protocol")}>{["RoCEv2", "InfiniBand NDR", "InfiniBand XDR", "BGP-EVPN", "ICI", "Ethernet"].map((p) => <option key={p}>{p}</option>)}</select></div>
          <div><label className={lbl}>Layer</label><select className={field} value={f.layer} onChange={set("layer")}>{LAYERS.slice(1).map((r) => <option key={r}>{r}</option>)}</select></div>
          <div><label className={lbl}>Speed Gbps</label><input type="number" className={field} value={f.speedGbps} onChange={set("speedGbps")} /></div>
          <div><label className={lbl}>Latency us</label><input type="number" step="0.01" className={field} value={f.latencyUs} onChange={set("latencyUs")} /></div>
          {f.sourceNodeId && f.sourceNodeId === f.targetNodeId && <div className="col-span-2 text-xs text-destructive">Source and target must differ.</div>}
          <button data-testid="button-submit-link" className={cn(btn.primary, "col-span-2")} disabled={m.isPending}>{m.isPending ? "Patching..." : "Create link"}</button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ExportDialog({ open, onOpenChange, clusterId, initialLayer }: { open: boolean; onOpenChange: (v: boolean) => void; clusterId: number; initialLayer: DiagramExportInputLayer }) {
  const { toast } = useToast();
  const [fmt, setFmt] = useState<DiagramExportInputFormat>("drawio");
  const [layer, setLayer] = useState<DiagramExportInputLayer>(initialLayer);
  const [telemetry, setTelemetry] = useState(true);
  const [res, setRes] = useState<DiagramExportResult | null>(null);
  useEffect(() => { if (open) { setLayer(initialLayer); setRes(null); } }, [open, initialLayer]);
  const m = useExportClusterDiagram({ mutation: { onSuccess: (r) => setRes(r) } });
  const download = () => {
    if (!res) return;
    const url = URL.createObjectURL(new Blob([res.content], { type: res.mimeType }));
    const a = document.createElement("a"); a.href = url; a.download = res.filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast({ title: `Downloaded ${res.filename}`, description: `${res.nodeCount} nodes · ${res.linkCount} links` });
  };
  const svgPreview = res && res.format.includes("svg") ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(res.content)}` : null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader><DialogTitle className="font-display">Export topology diagram</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {FORMATS.map((x) => (
            <button key={x.f} data-testid={`button-format-${x.f}`} onClick={() => { setFmt(x.f); setRes(null); }} className={cn("rounded-sm border px-3 py-2 text-left transition", fmt === x.f ? "border-accent bg-accent/10" : "border-border hover:bg-secondary")}>
              <div className="font-display font-semibold">{x.name}</div><div className="font-mono text-[10px] text-muted-foreground">{x.ext}</div>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <select data-testid="select-export-layer" className={cn(field, "w-auto py-1.5 text-xs")} value={layer} onChange={(e) => { setLayer(e.target.value as DiagramExportInputLayer); setRes(null); }}>{LAYERS.map((l) => <option key={l} value={l}>{l}</option>)}</select>
          <label className="flex items-center gap-2 font-mono text-xs"><input type="checkbox" data-testid="checkbox-telemetry" checked={telemetry} onChange={(e) => setTelemetry(e.target.checked)} />Include telemetry</label>
          <button data-testid="button-generate-export" className={cn(btn.primary, "ml-auto")} disabled={m.isPending} onClick={() => m.mutate({ id: clusterId, data: { format: fmt, layer, includeTelemetry: telemetry } })}><FileCode2 className="h-4 w-4" />{m.isPending ? "Rendering..." : "Generate"}</button>
        </div>
        {m.isPending && <Bone className="h-64" />}
        {m.isError && <div className="text-sm text-destructive">Export failed. Try again.</div>}
        {res && (
          <div className="rise">
            <div className="mb-2 flex items-center justify-between font-mono text-xs"><span data-testid="text-export-filename">{res.filename} · {res.nodeCount}n / {res.linkCount}l · {(res.content.length / 1024).toFixed(1)} KB</span>
              <button data-testid="button-download" className={btn.amber} onClick={download}><Download className="h-4 w-4" />Download</button></div>
            {svgPreview ? <div className="grid-bg max-h-72 overflow-auto rounded-sm border border-border p-2"><img src={svgPreview} alt="SVG preview" className="mx-auto max-w-full" /></div>
              : <pre data-testid="text-export-preview" className="max-h-72 overflow-auto rounded-sm bg-[hsl(222_32%_4%)] border border-white/10 p-3 font-mono text-[11px] leading-relaxed text-sidebar-foreground">{res.content.slice(0, 8000)}{res.content.length > 8000 ? "\n..." : ""}</pre>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function DiscoveryDialog({ open, onOpenChange, clusterId, onDone }: { open: boolean; onOpenChange: (v: boolean) => void; clusterId: number; onDone: (newNodeIds: number[]) => void }) {
  const { toast } = useToast();
  const [protocols, setProtocols] = useState<string[]>(["LLDP", "BGP-LS", "gNMI"]);
  const [cidr, setCidr] = useState("10.40.0.0/16");
  const [autoMap, setAutoMap] = useState(true);
  const m = useTriggerDiscoveryAgent({ mutation: { onSuccess: (r) => { onDone(r.addedNodes.map((n) => n.id)); onOpenChange(false); toast({ title: "Discovery complete", description: `${r.addedNodes.length} nodes, ${r.addedLinks.length} links mapped live.` }); } } });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle className="font-display">Autonomous discovery sweep</DialogTitle></DialogHeader>
        <div><label className={lbl}>Protocols</label>
          <div className="flex flex-wrap gap-1.5">{PROTOCOLS.map((p) => { const on = protocols.includes(p); return <button type="button" key={p} data-testid={`toggle-protocol-${p}`} onClick={() => setProtocols(on ? protocols.filter((x) => x !== p) : [...protocols, p])} className={cn("rounded-sm border px-2 py-1 font-mono text-[11px]", on ? "border-accent bg-accent text-accent-foreground" : "border-border")}>{p}</button>; })}</div></div>
        <div><label className={lbl}>Subnet CIDR</label><input data-testid="input-cidr" className={field} value={cidr} onChange={(e) => setCidr(e.target.value)} /></div>
        <label className="flex items-center gap-2 font-mono text-xs"><input type="checkbox" checked={autoMap} onChange={(e) => setAutoMap(e.target.checked)} />Auto-map onto canvas</label>
        {m.isPending && <div className="space-y-1 font-mono text-[11px] text-accent">{protocols.map((p, i) => <div key={p} className="rise" style={{ animationDelay: `${i * 0.25}s` }}>&gt; probing {p} ...</div>)}</div>}
        <button data-testid="button-run-discovery" className={btn.amber} disabled={m.isPending || !protocols.length} onClick={() => m.mutate({ data: { clusterId, protocols, subnetCidr: cidr, autoMap } })}><Radar className={cn("h-4 w-4", m.isPending && "animate-spin")} />{m.isPending ? "Sweeping fabric..." : "Run agent"}</button>
        {m.isError && <div className="text-xs text-destructive">Agent failed to start.</div>}
      </DialogContent>
    </Dialog>
  );
}
