import type { ClusterRow, TopologyLinkRow, TopologyNodeRow } from "@workspace/db";

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

const ROLE_COLORS: Record<string, { fill: string; stroke: string; text: string }> = {
  spine: { fill: "#0f2942", stroke: "#38bdf8", text: "#e0f2fe" },
  leaf: { fill: "#122b3a", stroke: "#22d3ee", text: "#cffafe" },
  gpu_superpod: { fill: "#0c2e24", stroke: "#10b981", text: "#d1fae5" },
  tpu_pod: { fill: "#281b44", stroke: "#a855f7", text: "#f3e8ff" },
  optical_switch: { fill: "#362511", stroke: "#f59e0b", text: "#fef3c7" },
  border_gateway: { fill: "#3b1724", stroke: "#f43f5e", text: "#ffe4e6" },
  database: { fill: "#1e1b3a", stroke: "#818cf8", text: "#e0e7ff" },
  kubernetes: { fill: "#0c253d", stroke: "#326ce5", text: "#dbeafe" },
};

function getDrawioShapeStyle(role: string): string {
  switch (role) {
    case "database":
      return "shape=cylinder3;whiteSpace=wrap;html=1;boundedLbl=1;backgroundOutline=1;size=14;";
    case "spine":
      return "shape=hexagon;perimeter=hexagonPerimeter2;whiteSpace=wrap;html=1;fixedSize=1;size=18;";
    case "kubernetes":
      return "rounded=1;arcSize=22;dashed=1;dashPattern=6 3;whiteSpace=wrap;html=1;";
    case "optical_switch":
      return "shape=rhombus;perimeter=rhombusPerimeter;whiteSpace=wrap;html=1;";
    case "border_gateway":
      return "rounded=1;arcSize=50;whiteSpace=wrap;html=1;";
    default:
      return "rounded=1;whiteSpace=wrap;html=1;";
  }
}

function getRoleColors(role: string) {
  return ROLE_COLORS[role] ?? { fill: "#1e293b", stroke: "#64748b", text: "#f1f5f9" };
}

export function generateDrawioXml(
  cluster: ClusterRow,
  nodes: TopologyNodeRow[],
  links: TopologyLinkRow[],
  includeTelemetry: boolean,
): string {
  const nodeCells = nodes
    .map((n) => {
      const colors = getRoleColors(n.role);
      const telemetryLine = includeTelemetry
        ? `&#xa;Util: ${n.utilizationPct.toFixed(1)}% | ${n.status.toUpperCase()}`
        : "";
      const asnLine = n.asn ? ` | AS${n.asn}` : "";
      const label = escapeXml(
        `${n.hostname}\n${n.vendor} ${n.model}\n${n.mgmtIp}${asnLine}\n${n.portCapacity}`,
      ).replace(/\n/g, "&#xa;") + telemetryLine;

      const shapeStyle = getDrawioShapeStyle(n.role);
      return `        <mxCell id="node-${n.id}" value="${label}" style="${shapeStyle}fillColor=${colors.fill};strokeColor=${colors.stroke};fontColor=${colors.text};strokeWidth=2;fontSize=11;fontFamily=Inter;" vertex="1" parent="1">
          <mxGeometry x="${Math.round(n.posX)}" y="${Math.round(n.posY)}" width="190" height="84" as="geometry" />
        </mxCell>`;
    })
    .join("\n");

  const linkCells = links
    .map((l) => {
      const stroke = l.status === "degraded" ? "#f59e0b" : l.status === "down" ? "#ef4444" : "#38bdf8";
      const label = escapeXml(
        `${l.protocol} ${l.speedGbps}G (${l.sourcePort} -> ${l.targetPort})${includeTelemetry ? ` | ${l.latencyUs}us` : ""}`,
      );
      return `        <mxCell id="link-${l.id}" value="${label}" style="edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;jettySize=auto;html=1;strokeColor=${stroke};strokeWidth=2;fontColor=#cbd5e1;fontSize=9;labelBackgroundColor=#0f172a;" edge="1" parent="1" source="node-${l.sourceNodeId}" target="node-${l.targetNodeId}">
          <mxGeometry relative="1" as="geometry" />
        </mxCell>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<mxfile host="FabricOS-Autonomous-Mapper" modified="${new Date().toISOString()}" agent="FabricOS AI Network Mapper 1.0" version="24.0.0">
  <diagram id="cluster-${cluster.id}" name="${escapeXml(cluster.name)}">
    <mxGraphModel dx="1420" dy="860" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1600" pageHeight="1000" background="#090d16">
      <root>
        <mxCell id="0" />
        <mxCell id="1" parent="0" />
${nodeCells}
${linkCells}
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>`;
}

export function generateVisioVdxXml(
  cluster: ClusterRow,
  nodes: TopologyNodeRow[],
  links: TopologyLinkRow[],
  includeTelemetry: boolean,
): string {
  const shapesXml = nodes
    .map((n, idx) => {
      const shapeId = idx + 1;
      const pinX = (n.posX / 96 + 1.5).toFixed(3);
      const pinY = (10 - n.posY / 96).toFixed(3);
      const colors = getRoleColors(n.role);
      const telemetry = includeTelemetry ? ` | ${n.utilizationPct.toFixed(0)}% util` : "";
      const text = escapeXml(
        `${n.hostname}\n${n.vendor} ${n.model}\n${n.mgmtIp} (${n.portCapacity})${telemetry}`,
      );

      return `        <Shape ID="${shapeId}" NameU="${escapeXml(n.hostname)}" Type="Shape">
          <XForm>
            <PinX>${pinX}</PinX>
            <PinY>${pinY}</PinY>
            <Width>2.100</Width>
            <Height>0.900</Height>
          </XForm>
          <Fill>
            <FillForegnd>${colors.fill}</FillForegnd>
          </Fill>
          <Line>
            <LineColor>${colors.stroke}</LineColor>
            <LineWeight>0.025</LineWeight>
          </Line>
          <Text>${text}</Text>
          <Prop NameU="Role"><Value>${escapeXml(n.role)}</Value></Prop>
          <Prop NameU="MgmtIP"><Value>${escapeXml(n.mgmtIp)}</Value></Prop>
          <Prop NameU="DiscoveredVia"><Value>${escapeXml(n.discoveredVia)}</Value></Prop>
        </Shape>`;
    })
    .join("\n");

  const nodeIndexMap = new Map<number, number>();
  nodes.forEach((n, idx) => nodeIndexMap.set(n.id, idx + 1));

  const connectorShapesXml = links
    .map((l, idx) => {
      const shapeId = nodes.length + idx + 1;
      const src = nodes.find((n) => n.id === l.sourceNodeId);
      const dst = nodes.find((n) => n.id === l.targetNodeId);
      const bx = src ? (src.posX / 96 + 1.5).toFixed(3) : "1.000";
      const by = src ? (10 - src.posY / 96).toFixed(3) : "5.000";
      const ex = dst ? (dst.posX / 96 + 1.5).toFixed(3) : "3.000";
      const ey = dst ? (10 - dst.posY / 96).toFixed(3) : "5.000";
      const text = escapeXml(`${l.protocol} ${l.speedGbps}G (${l.sourcePort} - ${l.targetPort})`);

      return `        <Shape ID="${shapeId}" NameU="Link-${l.id}" Type="Shape">
          <XForm1D>
            <BeginX>${bx}</BeginX>
            <BeginY>${by}</BeginY>
            <EndX>${ex}</EndX>
            <EndY>${ey}</EndY>
          </XForm1D>
          <Text>${text}</Text>
        </Shape>`;
    })
    .join("\n");

  const connectsXml = links
    .map((l, idx) => {
      const connId = nodes.length + idx + 1;
      const fromNode = nodeIndexMap.get(l.sourceNodeId);
      const toNode = nodeIndexMap.get(l.targetNodeId);
      if (!fromNode || !toNode) return "";
      return `        <Connect FromSheet="${connId}" FromCell="BeginX" ToSheet="${fromNode}" ToCell="PinX" />
        <Connect FromSheet="${connId}" FromCell="EndX" ToSheet="${toNode}" ToCell="PinX" />`;
    })
    .filter(Boolean)
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<VisioDocument xmlns="http://schemas.microsoft.com/visio/2003/core" xml:space="preserve">
  <DocumentProperties>
    <Title>${escapeXml(cluster.name)} — Autonomous Fabric Map</Title>
    <Creator>FabricOS Autonomous AI Network Mapper</Creator>
    <Description>${escapeXml(cluster.fabricType)} (${escapeXml(cluster.topologyArchitecture)}) — ${cluster.acceleratorCount}x ${escapeXml(cluster.acceleratorType)}</Description>
    <TimeCreated>${new Date().toISOString()}</TimeCreated>
  </DocumentProperties>
  <Pages>
    <Page ID="0" NameU="${escapeXml(cluster.name)}">
      <PageSheet>
        <PageProps>
          <PageWidth>16.5</PageWidth>
          <PageHeight>11.0</PageHeight>
        </PageProps>
      </PageSheet>
      <Shapes>
${shapesXml}
${connectorShapesXml}
      </Shapes>
      <Connects>
${connectsXml}
      </Connects>
    </Page>
  </Pages>
</VisioDocument>`;
}

export function generateFigmaSvg(
  cluster: ClusterRow,
  nodes: TopologyNodeRow[],
  links: TopologyLinkRow[],
  includeTelemetry: boolean,
): string {
  const nodeMap = new Map<number, TopologyNodeRow>();
  nodes.forEach((n) => nodeMap.set(n.id, n));

  const linksSvg = links
    .map((l) => {
      const src = nodeMap.get(l.sourceNodeId);
      const dst = nodeMap.get(l.targetNodeId);
      if (!src || !dst) return "";
      const x1 = src.posX + 95;
      const y1 = src.posY + 42;
      const x2 = dst.posX + 95;
      const y2 = dst.posY + 42;
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      const stroke = l.status === "degraded" ? "#f59e0b" : l.status === "down" ? "#ef4444" : "#38bdf8";
      return `    <g id="link-${l.id}" data-protocol="${escapeXml(l.protocol)}" data-speed="${l.speedGbps}G">
      <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="2" stroke-opacity="0.75" />
      <rect x="${mx - 44}" y="${my - 10}" width="88" height="18" rx="4" fill="#0f172a" stroke="${stroke}" stroke-width="1" />
      <text x="${mx}" y="${my + 3}" text-anchor="middle" fill="#e2e8f0" font-family="Inter, sans-serif" font-size="9">${escapeXml(l.protocol)} ${l.speedGbps}G</text>
    </g>`;
    })
    .join("\n");

  const nodesSvg = nodes
    .map((n) => {
      const colors = getRoleColors(n.role);
      const telemetryText = includeTelemetry
        ? `${n.utilizationPct.toFixed(0)}% util · ${n.status.toUpperCase()}`
        : n.portCapacity;
      const shapeSvg =
        n.role === "database"
          ? `<path d="M0,14 C0,4 190,4 190,14 L190,72 C190,82 0,82 0,72 Z" fill="${colors.fill}" stroke="${colors.stroke}" stroke-width="2" />
      <ellipse cx="95" cy="14" rx="95" ry="10" fill="${colors.fill}" stroke="${colors.stroke}" stroke-width="2" />`
          : n.role === "spine"
            ? `<polygon points="18,0 172,0 190,42 172,84 18,84 0,42" fill="${colors.fill}" stroke="${colors.stroke}" stroke-width="2" />`
            : n.role === "kubernetes"
              ? `<polygon points="16,0 174,0 190,16 190,68 174,84 16,84 0,68 0,16" fill="${colors.fill}" stroke="${colors.stroke}" stroke-width="2" stroke-dasharray="6 3" />`
              : `<rect width="190" height="84" rx="10" fill="${colors.fill}" stroke="${colors.stroke}" stroke-width="2" />`;
      return `    <g id="node-${n.id}" data-role="${escapeXml(n.role)}" transform="translate(${n.posX}, ${n.posY})">
      ${shapeSvg}
      <text x="16" y="30" fill="${colors.text}" font-family="Inter, sans-serif" font-size="11.5" font-weight="700">${escapeXml(n.hostname)}</text>
      <text x="16" y="45" fill="#94a3b8" font-family="Inter, sans-serif" font-size="9.5">${escapeXml(n.vendor)} ${escapeXml(n.model)}</text>
      <text x="16" y="59" fill="#cbd5e1" font-family="monospace" font-size="9.5">${escapeXml(n.mgmtIp)}${n.asn ? ` · AS${n.asn}` : ""}</text>
      <text x="16" y="73" fill="${colors.stroke}" font-family="Inter, sans-serif" font-size="9" font-weight="600">${escapeXml(telemetryText)}</text>
    </g>`;
    })
    .join("\n");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 760" width="1280" height="760">
  <rect width="1280" height="760" fill="#090d16" />
  <g id="header">
    <text x="32" y="36" fill="#f8fafc" font-family="Inter, sans-serif" font-size="18" font-weight="700">${escapeXml(cluster.name)} — ${escapeXml(cluster.fabricType)}</text>
    <text x="32" y="56" fill="#94a3b8" font-family="Inter, sans-serif" font-size="12">${escapeXml(cluster.datacenter)} · ${cluster.acceleratorCount}x ${escapeXml(cluster.acceleratorType)} · ${escapeXml(cluster.topologyArchitecture)}</text>
  </g>
  <g id="links">
${linksSvg}
  </g>
  <g id="nodes">
${nodesSvg}
  </g>
</svg>`;
}

export function generateFigmaJson(
  cluster: ClusterRow,
  nodes: TopologyNodeRow[],
  links: TopologyLinkRow[],
  includeTelemetry: boolean,
): string {
  const payload = {
    schema: "fabricos.figma.network-map/v1",
    generatedAt: new Date().toISOString(),
    frame: {
      name: `${cluster.name} — Autonomous Topology Map`,
      width: 1440,
      height: 900,
      background: "#090D16",
      metadata: {
        datacenter: cluster.datacenter,
        fabricType: cluster.fabricType,
        architecture: cluster.topologyArchitecture,
        accelerators: `${cluster.acceleratorCount}x ${cluster.acceleratorType}`,
        bandwidthTbps: cluster.bandwidthTbps,
      },
    },
    components: nodes.map((n) => ({
      id: `node-${n.id}`,
      type: "COMPONENT_INSTANCE",
      componentKey: `fabricos/network/${n.role}`,
      name: n.hostname,
      x: n.posX,
      y: n.posY,
      width: 190,
      height: 84,
      style: getRoleColors(n.role),
      properties: {
        hostname: n.hostname,
        vendor: n.vendor,
        model: n.model,
        mgmtIp: n.mgmtIp,
        asn: n.asn,
        portCapacity: n.portCapacity,
        layer: n.layer,
        discoveredVia: n.discoveredVia,
        ...(includeTelemetry
          ? { status: n.status, utilizationPct: n.utilizationPct }
          : {}),
      },
    })),
    connectors: links.map((l) => ({
      id: `link-${l.id}`,
      type: "CONNECTOR",
      startNodeId: `node-${l.sourceNodeId}`,
      endNodeId: `node-${l.targetNodeId}`,
      label: `${l.protocol} ${l.speedGbps}G`,
      strokeColor:
        l.status === "degraded"
          ? "#f59e0b"
          : l.status === "down"
            ? "#ef4444"
            : "#38bdf8",
      properties: {
        sourcePort: l.sourcePort,
        targetPort: l.targetPort,
        protocol: l.protocol,
        speedGbps: l.speedGbps,
        latencyUs: l.latencyUs,
        layer: l.layer,
        status: l.status,
      },
    })),
  };

  return JSON.stringify(payload, null, 2);
}
