import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPE } from "react";
import { Maximize2, Minus, Plus } from "lucide-react";
import type { TopologyLink, TopologyNode } from "@workspace/api-client-react";
import { useTheme } from "@/components/theme-provider";
import { cn } from "@/lib/utils";

const ROLE: Record<string, { c: string; tag: string; kind: string }> = {
  super_spine: { c: "262 76% 58%", tag: "SUPER-SPINE", kind: "ib_switch" },
  spine: { c: "217 91% 56%", tag: "IB SPINE", kind: "ib_switch" },
  leaf: { c: "172 72% 40%", tag: "LEAF SW", kind: "leaf_switch" },
  gpu_superpod: { c: "152 68% 42%", tag: "GPU RACK", kind: "gpu" },
  tpu_pod: { c: "266 74% 58%", tag: "TPU CUBE", kind: "tpu" },
  optical_switch: { c: "292 68% 54%", tag: "OCS PRISM", kind: "optical" },
  border_gateway: { c: "32 92% 50%", tag: "ROUTER GW", kind: "router" },
  database: { c: "238 78% 60%", tag: "DATABASE", kind: "database" },
  kubernetes: { c: "212 92% 52%", tag: "K8S PODS", kind: "kubernetes" },
};

export function roleOf(role: string) {
  const k = role.toLowerCase().replace(/[\s-]/g, "_");
  return (
    ROLE[k] ??
    Object.entries(ROLE).find(([r]) => k.includes(r))?.[1] ?? {
      c: "214 20% 56%",
      tag: role.toUpperCase().slice(0, 12),
      kind: "leaf_switch",
    }
  );
}

export const LAYER_COLOR: Record<string, string> = {
  physical: "215 24% 52%",
  roce_ib: "217 91% 56%",
  bgp_evpn: "32 92% 50%",
  kubernetes: "204 92% 48%",
  management: "266 74% 58%",
};

const NODE_HALF_W = 68;
const NODE_HALF_H = 58;
const bad = (s: string) => !["up", "healthy", "active", "online"].includes(s?.toLowerCase());

/**
 * Truly distinct, unmistakable 3D / iconic network engineering shapes centered at (0, 0).
 */
function UniqueHardwareShape({
  kind,
  color,
  sel,
  dark,
}: {
  kind: string;
  color: string;
  sel: boolean;
  dark: boolean;
}) {
  const stroke = sel ? `hsl(${color})` : dark ? `hsl(${color} / .85)` : `hsl(${color})`;
  const topFill = dark ? `hsl(${color} / .24)` : `hsl(${color} / .18)`;
  const frontFill = dark ? `hsl(${color} / .13)` : `hsl(${color} / .10)`;
  const sideFill = dark ? `hsl(${color} / .08)` : `hsl(${color} / .06)`;
  const baseFill = dark ? "hsl(224 22% 10%)" : "#ffffff";
  const sw = sel ? 2.2 : 1.5;

  // 1. DATABASE — Classic Tall 3D Stacked Cylinder
  if (kind === "database") {
    return (
      <g>
        {/* Cylinder body */}
        <path
          d="M-30,-28 L-30,22 C-30,31 30,31 30,22 L30,-28 Z"
          fill={baseFill}
          stroke={stroke}
          strokeWidth={sw}
        />
        <path
          d="M-30,-28 L-30,22 C-30,31 30,31 30,22 L30,-28 Z"
          fill={frontFill}
        />
        {/* Stacked platter bands */}
        <path d="M-30,-11 C-30,-3 30,-3 30,-11" fill="none" stroke={stroke} strokeWidth={1.3} strokeOpacity={0.85} />
        <path d="M-30,6 C-30,14 30,14 30,6" fill="none" stroke={stroke} strokeWidth={1.3} strokeOpacity={0.85} />
        {/* Top elliptical cap */}
        <ellipse cx={0} cy={-28} rx={30} ry={10} fill={baseFill} stroke={stroke} strokeWidth={sw} />
        <ellipse cx={0} cy={-28} rx={30} ry={10} fill={topFill} />
        {/* Platter activity LEDs */}
        <circle cx={-16} cy={-2} r={2.2} fill={`hsl(${color})`} />
        <circle cx={-16} cy={15} r={2.2} fill="hsl(152 70% 48%)" />
        <rect x={-8} y={-3.5} width={22} height={3} rx={1.5} fill={`hsl(${color} / .35)`} />
        <rect x={-8} y={13.5} width={16} height={3} rx={1.5} fill={`hsl(${color} / .35)`} />
      </g>
    );
  }

  // 2. INFINIBAND SPINE SWITCH — 3D Wide Hexagonal Isometric Prism with Crossbar Arrows
  if (kind === "ib_switch") {
    return (
      <g>
        {/* Front 3D bezel */}
        <polygon
          points="-52,-4 -30,14 30,14 52,-4 52,14 30,30 -30,30 -52,14"
          fill={baseFill}
          stroke={stroke}
          strokeWidth={sw}
          strokeLinejoin="round"
        />
        <polygon
          points="-52,-4 -30,14 30,14 52,-4 52,14 30,30 -30,30 -52,14"
          fill={frontFill}
        />
        {/* Top isometric hexagon deck */}
        <polygon
          points="-52,-4 -30,-24 30,-24 52,-4 30,14 -30,14"
          fill={baseFill}
          stroke={stroke}
          strokeWidth={sw}
          strokeLinejoin="round"
        />
        <polygon
          points="-52,-4 -30,-24 30,-24 52,-4 30,14 -30,14"
          fill={topFill}
        />
        {/* Bold InfiniBand Crossbar Arrows on top deck */}
        <g stroke={`hsl(${color})`} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M-24,-10 L24,-10 M17,-15 L24,-10 L17,-5" />
          <path d="M24,0 L-24,0 M-17,-5 L-24,0 L-17,5" />
          <path d="M-12,-17 L12,7 M12,-17 L-12,7" strokeWidth={1.3} strokeOpacity={0.55} />
        </g>
        {/* Front OSFP 800G port bank */}
        {[-22, -14, -6, 2, 10, 18].map((x, i) => (
          <rect
            key={i}
            x={x}
            y={19}
            width={5}
            height={6}
            rx={1}
            fill={i % 2 === 0 ? `hsl(${color})` : `hsl(${color} / .45)`}
          />
        ))}
      </g>
    );
  }

  // 3. LEAF SWITCH — 3D Isometric 1U Flat Rack Switch Box with Port Row
  if (kind === "leaf_switch") {
    return (
      <g>
        {/* Top isometric perspective face */}
        <polygon
          points="-52,-6 -38,-22 38,-22 52,-6"
          fill={baseFill}
          stroke={stroke}
          strokeWidth={sw}
          strokeLinejoin="round"
        />
        <polygon points="-52,-6 -38,-22 38,-22 52,-6" fill={topFill} />
        {/* Front 1U faceplate */}
        <rect
          x={-52}
          y={-6}
          width={104}
          height={26}
          rx={2}
          fill={baseFill}
          stroke={stroke}
          strokeWidth={sw}
        />
        <rect x={-52} y={-6} width={104} height={26} rx={2} fill={frontFill} />
        {/* Rack ears */}
        <rect x={-57} y={-4} width={5} height={22} rx={1} fill={`hsl(${color} / .5)`} />
        <rect x={52} y={-4} width={5} height={22} rx={1} fill={`hsl(${color} / .5)`} />
        {/* Top switch arrows */}
        <g stroke={`hsl(${color})`} strokeWidth={1.6} fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M-18,-15 h36 M13,-18 l5,3 -5,3" />
          <path d="M18,-11 h-36 M-13,-14 l-5,3 5,3" />
        </g>
        {/* 8 Front RJ45/OSFP switch ports */}
        {[-40, -30, -20, -10, 4, 14, 24, 34].map((x, i) => (
          <g key={i}>
            <rect x={x} y={1} width={7} height={9} rx={1} fill={`hsl(${color} / .28)`} stroke={`hsl(${color} / .8)`} strokeWidth={0.9} />
            <circle cx={x + 3.5} cy={14} r={1.4} fill={i % 3 === 0 ? "hsl(152 70% 48%)" : `hsl(${color})`} />
          </g>
        ))}
      </g>
    );
  }

  // 4. KUBERNETES — True 7-Sided Heptagon Shield with 7-Spoke Helm Wheel
  if (kind === "kubernetes") {
    const hept = "0,-38 30,-23 37,9 17,34 -17,34 -37,9 -30,-23";
    return (
      <g>
        <polygon points={hept} fill={baseFill} stroke={stroke} strokeWidth={sw + 0.4} strokeLinejoin="round" />
        <polygon points={hept} fill={topFill} />
        {/* Iconic 7-spoke Kubernetes wheel */}
        <g stroke={`hsl(${color})`} strokeWidth={2.2} fill="none" strokeLinecap="round">
          <circle cx={0} cy={0} r={17} />
          <circle cx={0} cy={0} r={6} fill={`hsl(${color} / .25)`} />
          {[0, 1, 2, 3, 4, 5, 6].map((i) => {
            const ang = (i * 2 * Math.PI) / 7 - Math.PI / 2;
            return (
              <line
                key={i}
                x1={Math.cos(ang) * 6}
                y1={Math.sin(ang) * 6}
                x2={Math.cos(ang) * 23}
                y2={Math.sin(ang) * 23}
              />
            );
          })}
        </g>
      </g>
    );
  }

  // 5. BORDER GATEWAY — Classic Circular 3D Core Router Medallion
  if (kind === "router") {
    return (
      <g>
        {/* 3D Cylinder Rim */}
        <path
          d="M-36,0 L-36,14 C-36,28 36,28 36,14 L36,0 Z"
          fill={baseFill}
          stroke={stroke}
          strokeWidth={sw}
        />
        <path d="M-36,0 L-36,14 C-36,28 36,28 36,14 L36,0 Z" fill={frontFill} />
        {/* Circular Top Face */}
        <ellipse cx={0} cy={0} rx={36} ry={22} fill={baseFill} stroke={stroke} strokeWidth={sw} />
        <ellipse cx={0} cy={0} rx={36} ry={22} fill={topFill} />
        {/* 4-Way Core Router Arrows */}
        <g stroke={`hsl(${color})`} strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M-18,-9 L-4,-2 M-10,-10 L-4,-2 L-13,-1" />
          <path d="M18,9 L4,2 M10,10 L4,2 L13,1" />
          <path d="M4,-2 L18,-9 M10,-10 L18,-9 L15,-2" />
          <path d="M-4,2 L-18,9 M-10,10 L-18,9 L-15,2" />
        </g>
      </g>
    );
  }

  // 6. OPTICAL CIRCUIT SWITCH (OCS) — Sharp 45° Diamond Prism with Laser Beams
  if (kind === "optical") {
    return (
      <g>
        <polygon
          points="0,-38 44,0 0,38 -44,0"
          fill={baseFill}
          stroke={stroke}
          strokeWidth={sw + 0.3}
          strokeLinejoin="round"
        />
        <polygon points="0,-38 44,0 0,38 -44,0" fill={topFill} />
        <polygon points="0,-24 26,0 0,24 -26,0" fill="none" stroke={`hsl(${color} / .55)`} strokeWidth={1.2} />
        {/* Refracted optical laser lines */}
        <g stroke={`hsl(${color})`} strokeWidth={1.8} strokeLinecap="round">
          <line x1={-32} y1={0} x2={-10} y2={0} />
          <line x1={-10} y1={0} x2={24} y2={-11} />
          <line x1={-10} y1={0} x2={28} y2={0} />
          <line x1={-10} y1={0} x2={24} y2={11} />
        </g>
      </g>
    );
  }

  // 7. TPU POD — True 3D Isometric Cube / 3D Torus Matrix
  if (kind === "tpu") {
    return (
      <g>
        {/* Top Face */}
        <polygon points="0,-36 34,-18 0,0 -34,-18" fill={baseFill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        <polygon points="0,-36 34,-18 0,0 -34,-18" fill={topFill} />
        {/* Left Face */}
        <polygon points="-34,-18 0,0 0,36 -34,18" fill={baseFill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        <polygon points="-34,-18 0,0 0,36 -34,18" fill={frontFill} />
        {/* Right Face */}
        <polygon points="34,-18 0,0 0,36 34,18" fill={baseFill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
        <polygon points="34,-18 0,0 0,36 34,18" fill={sideFill} />
        {/* Torus 3D Lattice Lines */}
        <g stroke={`hsl(${color} / .7)`} strokeWidth={1.1}>
          <line x1={-17} y1={-27} x2={17} y2={-9} />
          <line x1={17} y1={-27} x2={-17} y2={-9} />
          <line x1={-17} y1={-9} x2={-17} y2={27} />
          <line x1={17} y1={-9} x2={17} y2={27} />
          <line x1={-34} y1={0} x2={0} y2={18} />
          <line x1={34} y1={0} x2={0} y2={18} />
        </g>
      </g>
    );
  }

  // 8. GPU SUPERPOD — Tall Vertical 3D Multi-Blade Server Rack Tower
  return (
    <g>
      {/* Rack Cabinet Outer Frame */}
      <rect
        x={-30}
        y={-36}
        width={60}
        height={72}
        rx={5}
        fill={baseFill}
        stroke={stroke}
        strokeWidth={sw}
      />
      <rect x={-30} y={-36} width={60} height={72} rx={5} fill={sideFill} />
      {/* 4 Illuminated GPU Server Blades */}
      {[-28, -12, 4, 20].map((y, i) => (
        <g key={i}>
          <rect
            x={-23}
            y={y}
            width={46}
            height={11}
            rx={2}
            fill={topFill}
            stroke={`hsl(${color} / .75)`}
            strokeWidth={1.1}
          />
          <circle cx={-16} cy={y + 5.5} r={2} fill={i === 0 ? "hsl(152 70% 48%)" : `hsl(${color})`} />
          <line x1={-8} y1={y + 5.5} x2={17} y2={y + 5.5} stroke={`hsl(${color} / .65)`} strokeWidth={1.6} strokeDasharray="3 2" />
        </g>
      ))}
    </g>
  );
}

export function HDCanvas({
  nodes,
  links,
  layer = "all",
  selectedNode,
  selectedLink,
  onSelectNode,
  onSelectLink,
  onMoveEnd,
  flash,
  className,
  testId = "canvas-topology",
}: {
  nodes: TopologyNode[];
  links: TopologyLink[];
  layer?: string;
  selectedNode: number | null;
  selectedLink: number | null;
  onSelectNode: (id: number | null) => void;
  onSelectLink: (id: number | null) => void;
  onMoveEnd?: (id: number, x: number, y: number) => void;
  flash?: Set<number>;
  className?: string;
  testId?: string;
}) {
  const { theme } = useTheme();
  const dark = theme === "dark";
  const wrap = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const [pos, setPos] = useState<Record<number, { x: number; y: number }>>({});
  const drag = useRef<
    | { kind: "node"; id: number; dx: number; dy: number; moved: boolean }
    | { kind: "pan"; sx: number; sy: number; vx: number; vy: number }
    | null
  >(null);
  const moveRef = useRef(onMoveEnd);
  moveRef.current = onMoveEnd;
  const nodeKey = nodes.map((n) => n.id).join(",");

  const P = (n: TopologyNode) => pos[n.id] ?? { x: n.posX, y: n.posY };
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const vLinks = links.filter((l) => layer === "all" || l.layer === layer);
  const vNodes =
    layer === "all"
      ? nodes
      : nodes.filter(
          (n) =>
            n.layer === layer ||
            vLinks.some((l) => l.sourceNodeId === n.id || l.targetNodeId === n.id),
        );

  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;
  const fit = useCallback(() => {
    const el = wrap.current,
      ns = nodesRef.current;
    if (!el || !ns.length) return;
    const xs = ns.map((n) => n.posX),
      ys = ns.map((n) => n.posY);
    const minX = Math.min(...xs) - NODE_HALF_W - 60,
      maxX = Math.max(...xs) + NODE_HALF_W + 60,
      minY = Math.min(...ys) - NODE_HALF_H - 50,
      maxY = Math.max(...ys) + NODE_HALF_H + 95;
    const r = el.getBoundingClientRect();
    const k = Math.min(
      1.3,
      Math.max(0.22, Math.min(r.width / (maxX - minX), r.height / (maxY - minY))),
    );
    setView({
      k,
      x: (r.width - (maxX - minX) * k) / 2 - minX * k,
      y: (r.height - (maxY - minY) * k) / 2 - minY * k,
    });
  }, []);
  useEffect(() => {
    setPos({});
    const t = setTimeout(fit, 30);
    return () => clearTimeout(t);
  }, [nodeKey, fit]);

  const world = (e: { clientX: number; clientY: number }) => {
    const r = wrap.current!.getBoundingClientRect();
    return {
      x: (e.clientX - r.left - view.x) / view.k,
      y: (e.clientY - r.top - view.y) / view.k,
    };
  };
  const zoomAt = (f: number, cx?: number, cy?: number) => {
    const r = wrap.current?.getBoundingClientRect();
    if (!r) return;
    const px = cx ?? r.width / 2,
      py = cy ?? r.height / 2;
    setView((v) => {
      const k = Math.min(2.5, Math.max(0.15, v.k * f));
      return {
        k,
        x: px - ((px - v.x) / v.k) * k,
        y: py - ((py - v.y) / v.k) * k,
      };
    });
  };
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const h = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(e.deltaY < 0 ? 1.1 : 0.9, e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", h, { passive: false });
    return () => el.removeEventListener("wheel", h);
  });

  const down = (e: RPE) => {
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    drag.current = { kind: "pan", sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y };
    onSelectNode(null);
    onSelectLink(null);
  };
  const nodeDown = (e: RPE, n: TopologyNode) => {
    e.stopPropagation();
    wrap.current?.setPointerCapture?.(e.pointerId);
    const p = world(e),
      c = P(n);
    drag.current = { kind: "node", id: n.id, dx: p.x - c.x, dy: p.y - c.y, moved: false };
    onSelectNode(n.id);
    onSelectLink(null);
  };
  const move = (e: RPE) => {
    const d = drag.current;
    if (!d) return;
    if (d.kind === "pan") {
      setView((v) => ({ ...v, x: d.vx + e.clientX - d.sx, y: d.vy + e.clientY - d.sy }));
      return;
    }
    const p = world(e);
    d.moved = true;
    setPos((s) => ({ ...s, [d.id]: { x: Math.round(p.x - d.dx), y: Math.round(p.y - d.dy) } }));
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.kind === "node" && d.moved && pos[d.id])
      moveRef.current?.(d.id, pos[d.id].x, pos[d.id].y);
  };

  const pillBg = dark ? "hsl(224 22% 10% / .94)" : "hsl(0 0% 100% / .96)";
  const pillBorder = dark ? "hsl(220 16% 24%)" : "hsl(216 18% 82%)";
  const textPrimary = dark ? "hsl(210 20% 95%)" : "hsl(222 32% 11%)";
  const textMuted = dark ? "hsl(216 14% 62%)" : "hsl(218 14% 42%)";

  return (
    <div
      ref={wrap}
      data-testid={testId}
      className={cn(
        "grid-bg relative h-full min-h-[460px] w-full cursor-grab touch-none select-none overflow-hidden active:cursor-grabbing",
        className,
      )}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerLeave={up}
    >
      <svg className="absolute inset-0 h-full w-full">
        <defs>
          <filter id="node-shadow" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor={dark ? "#000000" : "#0f172a"} floodOpacity={dark ? "0.45" : "0.12"} />
          </filter>
        </defs>
        <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
          {vLinks.map((l) => {
            const a = byId.get(l.sourceNodeId),
              b = byId.get(l.targetNodeId);
            if (!a || !b) return null;
            const pa = P(a),
              pb = P(b);
            const vertical = Math.abs(pb.y - pa.y) > 40;
            const y1 = pa.y + (vertical ? (pb.y > pa.y ? 34 : -34) : 0);
            const y2 = pb.y + (vertical ? (pb.y > pa.y ? -34 : 34) : 0);
            const my = (y1 + y2) / 2,
              mx = (pa.x + pb.x) / 2;
            const d = vertical
              ? `M${pa.x},${y1} C${pa.x},${my} ${pb.x},${my} ${pb.x},${y2}`
              : `M${pa.x},${pa.y} C${mx},${pa.y - 60} ${mx},${pb.y - 60} ${pb.x},${pb.y}`;
            const hot = selectedNode === a.id || selectedNode === b.id || selectedLink === l.id;
            const col = bad(l.status) ? "350 78% 54%" : LAYER_COLOR[l.layer] ?? "215 24% 52%";
            const dim = (selectedNode != null || selectedLink != null) && !hot;
            const dur = Math.max(0.9, 3.2 - l.speedGbps / 400);
            return (
              <g
                key={l.id}
                opacity={dim ? 0.16 : 1}
                className="cursor-pointer"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSelectLink(l.id);
                  onSelectNode(null);
                }}
                data-testid={`link-${l.id}`}
              >
                <path d={d} fill="none" stroke="transparent" strokeWidth={14} />
                <path d={d} fill="none" stroke={`hsl(${col} / .18)`} strokeWidth={hot ? 6 : 3.5} />
                <path
                  d={d}
                  fill="none"
                  stroke={`hsl(${col})`}
                  strokeWidth={hot ? 2.1 : 1.4}
                  className={bad(l.status) ? "link-flow" : ""}
                />
                {!dim && (
                  <circle r={hot ? 3.2 : 2.3} fill={`hsl(${col})`}>
                    <animateMotion dur={`${dur}s`} repeatCount="indefinite" path={d} />
                  </circle>
                )}
                {(hot || view.k > 0.78) && (
                  <g transform={`translate(${vertical ? (pa.x + pb.x) / 2 : mx},${vertical ? my : (pa.y + pb.y) / 2 - 45})`}>
                    <rect x={-38} y={-9} width={76} height={18} rx={9} fill={pillBg} stroke={`hsl(${col} / .65)`} strokeWidth={1} />
                    <text textAnchor="middle" y={3.5} fontSize={8.8} fontWeight={500} fontFamily="IBM Plex Mono" fill={`hsl(${col})`}>
                      {l.speedGbps}G · {l.latencyUs}us
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {vNodes.map((n) => {
            const p = P(n),
              r = roleOf(n.role),
              sel = selectedNode === n.id,
              u = Math.max(0, Math.min(100, n.utilizationPct));
            const uc = u > 85 ? "350 78% 54%" : u > 65 ? "34 92% 48%" : "152 68% 42%";
            return (
              <g
                key={n.id}
                transform={`translate(${p.x},${p.y})`}
                onPointerDown={(e) => nodeDown(e, n)}
                className="cursor-pointer"
                data-testid={`node-${n.id}`}
              >
                {flash?.has(n.id) && (
                  <circle r={54} fill="none" stroke="hsl(152 70% 48%)" strokeWidth={2} className="pulse-dot" />
                )}
                {sel && (
                  <circle r={52} fill={`hsl(${r.c} / .09)`} stroke={`hsl(${r.c})`} strokeWidth={1.6} strokeDasharray="4 3" />
                )}

                <g filter="url(#node-shadow)">
                  <UniqueHardwareShape kind={r.kind} color={r.c} sel={sel} dark={dark} />
                </g>

                {/* Status LED */}
                <circle
                  cx={36}
                  cy={-30}
                  r={4.2}
                  fill={bad(n.status) ? "hsl(350 78% 54%)" : "hsl(152 70% 45%)"}
                  stroke={dark ? "hsl(224 22% 8%)" : "#ffffff"}
                  strokeWidth={1.5}
                />

                {/* Clean Caption Pill directly beneath the unique hardware shape */}
                <g transform="translate(0, 44)">
                  <rect
                    x={-84}
                    y={0}
                    width={168}
                    height={46}
                    rx={7}
                    fill={pillBg}
                    stroke={sel ? `hsl(${r.c})` : pillBorder}
                    strokeWidth={sel ? 1.4 : 1}
                  />
                  <text
                    x={0}
                    y={13}
                    textAnchor="middle"
                    fontSize={7.8}
                    fontWeight={600}
                    letterSpacing=".08em"
                    fontFamily="IBM Plex Mono"
                    fill={`hsl(${r.c})`}
                  >
                    {r.tag} · {n.portCapacity.slice(0, 14)}
                  </text>
                  <text
                    x={0}
                    y={26}
                    textAnchor="middle"
                    fontSize={11}
                    fontWeight={700}
                    fontFamily="Plus Jakarta Sans"
                    fill={textPrimary}
                  >
                    {n.hostname.length > 22 ? n.hostname.slice(0, 21) + "…" : n.hostname}
                  </text>
                  <text
                    x={0}
                    y={37}
                    textAnchor="middle"
                    fontSize={8}
                    fontFamily="IBM Plex Mono"
                    fill={textMuted}
                  >
                    {n.mgmtIp}
                    {n.asn ? ` · AS${n.asn}` : ""} · {u.toFixed(0)}%
                  </text>
                  <rect x={-72} y={41} width={144} height={2.5} rx={1.2} fill={dark ? "hsl(220 16% 18%)" : "hsl(216 18% 90%)"} />
                  <rect x={-72} y={41} width={(144 * u) / 100} height={2.5} rx={1.2} fill={`hsl(${uc})`} />
                </g>
              </g>
            );
          })}
        </g>
      </svg>

      {/* Zoom controls */}
      <div
        className="absolute right-3 top-3 flex flex-col overflow-hidden rounded-lg border border-border bg-card/95 shadow-xs backdrop-blur"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <button data-testid="button-zoom-in" onClick={() => zoomAt(1.2)} className="p-2 text-muted-foreground hover:bg-secondary hover:text-foreground">
          <Plus className="h-3.5 w-3.5" />
        </button>
        <button data-testid="button-zoom-out" onClick={() => zoomAt(1 / 1.2)} className="border-y border-border p-2 text-muted-foreground hover:bg-secondary hover:text-foreground">
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button data-testid="button-zoom-fit" onClick={fit} className="p-2 text-muted-foreground hover:bg-secondary hover:text-foreground">
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Bottom Layer + Unique Hardware Shape Legend */}
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card/95 px-3 py-1.5 font-mono text-[9px] uppercase tracking-wider text-muted-foreground shadow-xs backdrop-blur">
          {Object.entries(LAYER_COLOR).map(([k, c]) => (
            <span key={k} className="flex items-center gap-1.5">
              <span className="h-[2.5px] w-3.5 rounded" style={{ background: `hsl(${c})` }} />
              {k.replace("_", " ")}
            </span>
          ))}
          <span className="font-semibold text-primary">{Math.round(view.k * 100)}%</span>
        </div>

        <div className="hidden flex-wrap items-center gap-3 rounded-lg border border-border bg-card/95 px-3 py-1.5 font-mono text-[9px] uppercase tracking-wider text-muted-foreground shadow-xs backdrop-blur lg:flex">
          <span className="flex items-center gap-1"><svg width="14" height="10"><polygon points="3,0 11,0 14,5 11,10 3,10 0,5" fill="none" stroke="hsl(217 91% 56%)" strokeWidth="1.3" /></svg>IB Switch</span>
          <span className="flex items-center gap-1"><svg width="14" height="10"><rect x="1" y="2" width="12" height="6" rx="1" fill="none" stroke="hsl(172 72% 40%)" strokeWidth="1.3" /></svg>Leaf SW</span>
          <span className="flex items-center gap-1"><svg width="12" height="12"><ellipse cx="6" cy="3" rx="4.5" ry="1.8" fill="none" stroke="hsl(238 78% 60%)" strokeWidth="1.3" /><path d="M1.5,3 v6 c0,1 2,1.8 4.5,1.8 s4.5,-0.8 4.5,-1.8 V3" fill="none" stroke="hsl(238 78% 60%)" strokeWidth="1.3" /></svg>Database</span>
          <span className="flex items-center gap-1"><svg width="12" height="12"><polygon points="6,0.5 11,3 11.5,8.5 8,11.5 4,11.5 0.5,8.5 1,3" fill="none" stroke="hsl(212 92% 52%)" strokeWidth="1.3" /></svg>K8s Shield</span>
          <span className="flex items-center gap-1"><svg width="12" height="12"><circle cx="6" cy="6" r="5" fill="none" stroke="hsl(32 92% 50%)" strokeWidth="1.3" /></svg>Router</span>
          <span className="flex items-center gap-1"><svg width="10" height="12"><rect x="1.5" y="1" width="7" height="10" rx="1" fill="none" stroke="hsl(152 68% 42%)" strokeWidth="1.3" /></svg>GPU Rack</span>
        </div>
      </div>
    </div>
  );
}
