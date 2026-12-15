import { useEffect, useMemo, useState } from "react";
import { Activity, ArrowDownRight, ArrowUpRight, Pause, Play, Radio, ShieldAlert, Zap } from "lucide-react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { TopologyLink, TopologyNode } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";

interface RealtimeTelemetryProps {
  nodes: TopologyNode[];
  links: TopologyLink[];
  clusterName?: string;
}

type LinkDirection = "UPLINK" | "DOWNLINK" | "BORDER_UL" | "K8S_DB";

const TIER_RANK: Record<string, number> = {
  super_spine: 1,
  spine: 1,
  optical_switch: 1,
  border_gateway: 2,
  leaf: 2,
  gpu_superpod: 3,
  tpu_pod: 3,
  kubernetes: 4,
  database: 4,
};

export function classifyLinkDirection(
  src?: TopologyNode,
  dst?: TopologyNode,
): { dir: LinkDirection; label: string; color: string } {
  if (!src || !dst) return { dir: "DOWNLINK", label: "FABRIC LINK", color: "text-primary" };
  if (src.role === "kubernetes" || dst.role === "kubernetes" || src.role === "database" || dst.role === "database") {
    return { dir: "K8S_DB", label: "K8S / DB LINK", color: "text-[hsl(212_96%_72%)]" };
  }
  if (src.role === "border_gateway" || dst.role === "border_gateway") {
    return { dir: "BORDER_UL", label: "BORDER UPLINK", color: "text-[hsl(38_96%_66%)]" };
  }
  const r1 = TIER_RANK[src.role] ?? 2;
  const r2 = TIER_RANK[dst.role] ?? 2;
  // Spine <-> Leaf is Spine-Leaf Uplink trunk; Leaf <-> GPU/TPU Pod is Downlink access
  if ((r1 === 1 && r2 === 2) || (r1 === 2 && r2 === 1)) {
    return { dir: "UPLINK", label: "SPINE-LEAF UPLINK", color: "text-primary" };
  }
  return { dir: "DOWNLINK", label: "LEAF-POD DOWNLINK", color: "text-emerald-400" };
}

interface SamplePoint {
  t: string;
  uplinkTbps: number;
  downlinkTbps: number;
  p99LatUs: number;
}

export function RealtimeTelemetryPanel({ nodes, links, clusterName }: RealtimeTelemetryProps) {
  const [live, setLive] = useState(true);
  const [tick, setTick] = useState(0);
  const [filterDir, setFilterDir] = useState<"ALL" | LinkDirection>("ALL");
  const [series, setSeries] = useState<SamplePoint[]>([]);

  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const classified = useMemo(() => {
    return links.map((l, idx) => {
      const src = byId.get(l.sourceNodeId);
      const dst = byId.get(l.targetNodeId);
      const meta = classifyLinkDirection(src, dst);
      // Deterministic micro-jitter per tick for realistic gNMI streaming feel
      const wave = Math.sin((tick + idx * 1.7) * 0.85) * 4.2 + Math.cos((tick + idx) * 0.45) * 2.1;
      const liveUtil = Math.max(8, Math.min(99, Number((l.utilizationPct + (live ? wave : 0)).toFixed(1))));
      const liveGbps = Number(((l.speedGbps * liveUtil) / 100).toFixed(1));
      const liveLat = Math.max(0.2, Number((l.latencyUs + (live ? wave * 0.015 : 0)).toFixed(2)));
      const rxDbm = Number((-2.1 - (liveUtil / 100) * 3.4 - (l.status !== "up" ? 3.2 : 0)).toFixed(1));
      const ecnMarks = liveUtil > 78 ? Math.round((liveUtil - 74) * 320 + (tick % 7) * 19) : Math.round((tick + idx) % 6);
      return { link: l, src, dst, meta, liveUtil, liveGbps, liveLat, rxDbm, ecnMarks };
    });
  }, [links, byId, tick, live]);

  useEffect(() => {
    if (!live) return;
    const id = setInterval(() => setTick((t) => t + 1), 2000);
    return () => clearInterval(id);
  }, [live]);

  useEffect(() => {
    if (!classified.length) return;
    const baseUl =
      classified
        .filter((c) => c.meta.dir === "UPLINK" || c.meta.dir === "BORDER_UL")
        .reduce((s, c) => s + c.liveGbps, 0) / 1000;
    const baseDl =
      classified
        .filter((c) => c.meta.dir === "DOWNLINK" || c.meta.dir === "K8S_DB")
        .reduce((s, c) => s + c.liveGbps, 0) / 1000;
    const p99LatUs = Number(
      Math.max(...classified.map((c) => c.liveLat), 0.3).toFixed(2),
    );
    const now = Date.now();
    const label = new Date(now).toLocaleTimeString([], { minute: "2-digit", second: "2-digit" });
    setSeries((prev) => {
      if (prev.length === 0) {
        return Array.from({ length: 10 }, (_, idx) => {
          const offset = (9 - idx) * 2000;
          const w = Math.sin(idx * 0.9) * 0.14;
          return {
            t: new Date(now - offset).toLocaleTimeString([], { minute: "2-digit", second: "2-digit" }),
            uplinkTbps: Number(Math.max(0.1, baseUl + w).toFixed(2)),
            downlinkTbps: Number(Math.max(0.1, baseDl - w * 0.7).toFixed(2)),
            p99LatUs,
          };
        });
      }
      return [
        ...prev.slice(-14),
        {
          t: label,
          uplinkTbps: Number(baseUl.toFixed(2)),
          downlinkTbps: Number(baseDl.toFixed(2)),
          p99LatUs,
        },
      ];
    });
  }, [tick, classified.length]);

  const analysis = useMemo(() => {
    const uplinkCap = classified
      .filter((c) => c.meta.dir === "UPLINK")
      .reduce((s, c) => s + c.link.speedGbps, 0);
    const downlinkCap = classified
      .filter((c) => c.meta.dir === "DOWNLINK")
      .reduce((s, c) => s + c.link.speedGbps, 0);
    const ratio = uplinkCap > 0 ? Number((downlinkCap / uplinkCap).toFixed(2)) : 1;
    const hottest = [...classified].sort((a, b) => b.liveUtil - a.liveUtil)[0];
    const totalEcn = classified.reduce((s, c) => s + c.ecnMarks, 0);
    const degraded = classified.filter((c) => c.link.status !== "up" || c.liveUtil > 88).length;
    return { uplinkCap, downlinkCap, ratio, hottest, totalEcn, degraded };
  }, [classified]);

  const shown = filterDir === "ALL" ? classified : classified.filter((c) => c.meta.dir === filterDir);

  return (
    <div className="space-y-4">
      {/* Live Collector Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className={cn("h-2 w-2 rounded-full", live ? "bg-emerald-400 pulse-dot shadow-[0_0_8px_hsl(152_70%_52%)]" : "bg-muted-foreground")} />
          <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-primary">
            gNMI / UFM Real-Time Telemetry · {clusterName || "Active Fabric"}
          </span>
        </div>
        <button
          data-testid="button-toggle-telemetry"
          onClick={() => setLive((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-md border border-border bg-secondary/70 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-foreground hover:border-primary/40 hover:text-primary"
        >
          {live ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
          {live ? "Live 500ms" : "Paused"}
        </button>
      </div>

      {/* Spine-Leaf Analysis Summary Cards */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <div className="rounded-lg border border-border bg-secondary/40 p-2.5">
          <div className="flex items-center gap-1 font-mono text-[9px] uppercase text-muted-foreground">
            <ArrowUpRight className="h-3 w-3 text-primary" />Spine-Leaf Uplinks
          </div>
          <div className="mt-1 font-display text-lg font-semibold tnum text-foreground">
            {(analysis.uplinkCap / 1000).toFixed(1)} <span className="font-mono text-[10px] text-primary">Tbps</span>
          </div>
        </div>
        <div className="rounded-lg border border-border bg-secondary/40 p-2.5">
          <div className="flex items-center gap-1 font-mono text-[9px] uppercase text-muted-foreground">
            <ArrowDownRight className="h-3 w-3 text-emerald-500" />Leaf-Pod Downlinks
          </div>
          <div className="mt-1 font-display text-lg font-semibold tnum text-foreground">
            {(analysis.downlinkCap / 1000).toFixed(1)} <span className="font-mono text-[10px] text-emerald-500">Tbps</span>
          </div>
        </div>
        <div className="rounded-lg border border-border bg-secondary/40 p-2.5">
          <div className="flex items-center gap-1 font-mono text-[9px] uppercase text-muted-foreground">
            <Zap className="h-3 w-3 text-amber-500" />Oversubscription
          </div>
          <div className="mt-1 font-display text-lg font-semibold tnum text-foreground">
            {analysis.ratio <= 1 ? "1:1" : `${analysis.ratio}:1`}{" "}
            <span className="font-mono text-[10px] text-emerald-500">
              {analysis.ratio <= 1.05 ? "Non-Blocking" : "Converged"}
            </span>
          </div>
        </div>
        <div className="rounded-lg border border-border bg-secondary/40 p-2.5">
          <div className="flex items-center gap-1 font-mono text-[9px] uppercase text-muted-foreground">
            <ShieldAlert className="h-3 w-3 text-destructive" />ECN / Hot Links
          </div>
          <div className="mt-1 font-display text-lg font-semibold tnum text-foreground">
            {analysis.totalEcn.toLocaleString()}{" "}
            <span className="font-mono text-[10px] text-muted-foreground">marks/s · {analysis.degraded} hot</span>
          </div>
        </div>
      </div>

      {/* Live Streaming Telemetry Chart */}
      <div className="rounded-lg border border-border bg-secondary/30 p-3">
        <div className="mb-2 flex items-center justify-between font-mono text-[10px] text-muted-foreground">
          <span className="flex items-center gap-1.5"><Radio className="h-3 w-3 text-primary" />REAL-TIME UPLINK VS DOWNLINK THROUGHPUT (TBPS)</span>
          {analysis.hottest && (
            <span className="text-[hsl(38_96%_66%)]">
              Peak: {analysis.hottest.src?.hostname} → {analysis.hottest.dst?.hostname} ({analysis.hottest.liveUtil}%)
            </span>
          )}
        </div>
        <div className="h-36 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={series}>
              <defs>
                <linearGradient id="ulGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="hsl(186 96% 58%)" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="hsl(186 96% 58%)" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="dlGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="hsl(152 70% 52%)" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="hsl(152 70% 52%)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="t" tick={{ fontSize: 9, fill: "#64748b" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 9, fill: "#64748b" }} axisLine={false} tickLine={false} width={34} />
              <Tooltip
                contentStyle={{
                  background: "hsl(222 30% 7%)",
                  border: "1px solid rgba(255,255,255,0.12)",
                  borderRadius: "8px",
                  fontSize: "11px",
                  fontFamily: "JetBrains Mono",
                }}
              />
              <Area type="monotone" dataKey="uplinkTbps" name="Spine-Leaf Uplinks (Tbps)" stroke="hsl(186 96% 58%)" fill="url(#ulGrad)" strokeWidth={1.8} isAnimationActive={false} />
              <Area type="monotone" dataKey="downlinkTbps" name="Leaf-Pod Downlinks (Tbps)" stroke="hsl(152 70% 52%)" fill="url(#dlGrad)" strokeWidth={1.8} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Uplink / Downlink Direction Filter + Live Matrix */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(["ALL", "UPLINK", "DOWNLINK", "BORDER_UL", "K8S_DB"] as const).map((d) => (
          <button
            key={d}
            data-testid={`filter-dir-${d}`}
            onClick={() => setFilterDir(d)}
            className={cn(
              "rounded-md border px-2 py-1 font-mono text-[10px] uppercase tracking-wider transition",
              filterDir === d
                ? "border-primary/50 bg-primary/15 text-primary"
                : "border-border text-muted-foreground hover:text-foreground",
            )}
          >
            {d.replace("_", " ")}
          </button>
        ))}
      </div>

      <div className="max-h-60 overflow-auto rounded-lg border border-border">
        <table className="w-full text-left font-mono text-[10.5px]">
          <thead className="sticky top-0 bg-secondary text-[9px] uppercase tracking-wider text-muted-foreground">
            <tr className="border-b border-border">
              <th className="px-2.5 py-2">Direction</th>
              <th className="px-2.5 py-2">Source → Target (Ports)</th>
              <th className="px-2.5 py-2 text-right">Live Gbps</th>
              <th className="px-2.5 py-2 text-right">Lat</th>
              <th className="px-2.5 py-2 text-right">Optic Rx</th>
              <th className="px-2.5 py-2 text-right">ECN/s</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {shown.map(({ link, src, dst, meta, liveUtil, liveGbps, liveLat, rxDbm, ecnMarks }) => (
              <tr key={link.id} className="hover:bg-secondary/50">
                <td className="px-2.5 py-1.5">
                  <span className={cn("font-semibold", meta.color)}>{meta.label}</span>
                </td>
                <td className="px-2.5 py-1.5 text-foreground/90">
                  {src?.hostname ?? `#${link.sourceNodeId}`}:{link.sourcePort} → {dst?.hostname ?? `#${link.targetNodeId}`}:{link.targetPort}
                </td>
                <td className="px-2.5 py-1.5 text-right tnum">
                  <span className={liveUtil > 85 ? "text-destructive" : "text-foreground"}>{liveGbps}G</span>
                  <span className="ml-1 text-muted-foreground">({liveUtil}%)</span>
                </td>
                <td className="px-2.5 py-1.5 text-right tnum text-primary">{liveLat}us</td>
                <td className="px-2.5 py-1.5 text-right tnum text-muted-foreground">{rxDbm} dBm</td>
                <td className={cn("px-2.5 py-1.5 text-right tnum", ecnMarks > 100 ? "text-[hsl(38_96%_64%)]" : "text-muted-foreground")}>
                  {ecnMarks}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Automated AI Telemetry Insight */}
      <div className="flex items-start gap-2.5 rounded-lg border border-primary/25 bg-primary/[0.05] p-3 text-xs text-foreground/90">
        <Activity className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <div>
          <span className="font-mono text-[10px] uppercase tracking-wider text-primary">Autonomous Telemetry Analysis: </span>
          {analysis.degraded > 0
            ? `${analysis.degraded} high-utilization or degraded spine-leaf link(s) detected with ${analysis.totalEcn.toLocaleString()} ECN marks/s. Recommend shifting AllReduce rails onto under-utilized uplinks or tightening ECN thresholds.`
            : `All ${classified.length} mapped uplinks and downlinks are operating within lossless SLA (${analysis.ratio <= 1.05 ? "1:1 non-blocking" : `${analysis.ratio}:1`} bisection) with healthy optical Rx margins.`}
        </div>
      </div>
    </div>
  );
}
