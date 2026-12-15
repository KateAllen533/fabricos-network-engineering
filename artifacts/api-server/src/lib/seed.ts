import {
  db,
  clustersTable,
  topologyNodesTable,
  topologyLinksTable,
  agentRunsTable,
  networkAnomaliesTable,
  enterpriseIntegrationsTable,
  integrationPlanStepsTable,
} from "@workspace/db";
import { count } from "drizzle-orm";
import { logger } from "./logger";
import { synthesizeClusterConfig } from "./config-synthesizer";

let seeded = false;
let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (seeded) return;
  if (seedPromise) return seedPromise;
  seedPromise = runSeed().finally(() => {
    seedPromise = null;
  });
  return seedPromise;
}

async function runSeed(): Promise<void> {
  if (seeded) return;

  const [{ value: existingClusters }] = await db
    .select({ value: count() })
    .from(clustersTable);

  if (existingClusters > 0) {
    await ensureJuniperAzureSystems();
    seeded = true;
    return;
  }

  logger.info("Seeding FabricOS initial enterprise GPU/TPU network engineering data");

  const now = new Date();
  const minsAgo = (m: number) => new Date(now.getTime() - m * 60_000);

  // 1. Seed 3 Enterprise GPU/TPU Clusters
  const [c1, c2, c3] = await db
    .insert(clustersTable)
    .values([
      {
        name: "US-EAST-AI-POD-01",
        datacenter: "Ashburn Equinix DC11",
        acceleratorType: "NVIDIA H200 SXM",
        acceleratorCount: 1024,
        fabricType: "InfiniBand NDR 400G",
        topologyArchitecture: "Rail-Optimized 3-Tier Fat-Tree",
        autonomyLevel: 4,
        healthScore: 99.1,
        status: "healthy",
        bandwidthTbps: 409.6,
        intentPolicy: "Non-blocking 1:1 8-rail InfiniBand NDR with SHARP v3 collectives and autonomous BER optical isolation.",
        generatedConfig: "",
        lastMappedAt: minsAgo(12),
      },
      {
        name: "EU-WEST-ROCE-02",
        datacenter: "Frankfurt Digital Realty FRA14",
        acceleratorType: "NVIDIA B200 Blackwell",
        acceleratorCount: 512,
        fabricType: "RoCEv2 800G Ethernet",
        topologyArchitecture: "2-Tier Leaf-Spine Clos (BGP-EVPN)",
        autonomyLevel: 3,
        healthScore: 94.6,
        status: "degraded",
        bandwidthTbps: 204.8,
        intentPolicy: "Zero-drop RoCEv2 Priority 3 PFC with dynamic ECN marking and 64-way ECMP BGP-EVPN multi-tenant isolation.",
        generatedConfig: "",
        lastMappedAt: minsAgo(28),
      },
      {
        name: "US-WEST-TPU-03",
        datacenter: "Oregon Hyperscale Pod B",
        acceleratorType: "Google TPU v6e Trillium",
        acceleratorCount: 2048,
        fabricType: "3D Torus ICI + OCS Optical",
        topologyArchitecture: "Reconfigurable 3D Torus + DCN Spine",
        autonomyLevel: 4,
        healthScore: 98.8,
        status: "healthy",
        bandwidthTbps: 819.2,
        intentPolicy: "Optical Circuit Switch (OCS) dynamic 3D Torus with sub-20ms failed-cube bypass and 64-way DCN checkpoint uplinks.",
        generatedConfig: "",
        lastMappedAt: minsAgo(45),
      },
    ])
    .returning();

  // Populate initial synthesized configs
  for (const c of [c1, c2, c3]) {
    const { config } = synthesizeClusterConfig(c, c.intentPolicy, c.fabricType);
    await db
      .update(clustersTable)
      .set({ generatedConfig: config })
      .where(countEq(c.id));
  }

  // 2. Seed Topology Nodes & Links for Cluster 1 (InfiniBand NDR Fat-Tree)
  const c1Nodes = await db
    .insert(topologyNodesTable)
    .values([
      {
        clusterId: c1.id,
        hostname: "ib-spine-01.iad11",
        role: "spine",
        vendor: "NVIDIA",
        model: "Quantum-2 QM9700",
        layer: "roce_ib",
        mgmtIp: "10.240.0.11",
        asn: 65100,
        portCapacity: "64x400G NDR OSFP",
        status: "online",
        utilizationPct: 68.4,
        posX: 250,
        posY: 80,
        discoveredVia: "InfiniBand SM + gNMI",
      },
      {
        clusterId: c1.id,
        hostname: "ib-spine-02.iad11",
        role: "spine",
        vendor: "NVIDIA",
        model: "Quantum-2 QM9700",
        layer: "roce_ib",
        mgmtIp: "10.240.0.12",
        asn: 65100,
        portCapacity: "64x400G NDR OSFP",
        status: "online",
        utilizationPct: 64.2,
        posX: 620,
        posY: 80,
        discoveredVia: "InfiniBand SM + gNMI",
      },
      {
        clusterId: c1.id,
        hostname: "ib-leaf-r1.iad11",
        role: "leaf",
        vendor: "NVIDIA",
        model: "Quantum-2 QM9790",
        layer: "roce_ib",
        mgmtIp: "10.240.1.11",
        asn: 65101,
        portCapacity: "64x400G NDR OSFP",
        status: "online",
        utilizationPct: 74.1,
        posX: 90,
        posY: 260,
        discoveredVia: "InfiniBand SM + LLDP",
      },
      {
        clusterId: c1.id,
        hostname: "ib-leaf-r2.iad11",
        role: "leaf",
        vendor: "NVIDIA",
        model: "Quantum-2 QM9790",
        layer: "roce_ib",
        mgmtIp: "10.240.1.12",
        asn: 65102,
        portCapacity: "64x400G NDR OSFP",
        status: "online",
        utilizationPct: 71.8,
        posX: 430,
        posY: 260,
        discoveredVia: "InfiniBand SM + LLDP",
      },
      {
        clusterId: c1.id,
        hostname: "dcn-border-01.iad11",
        role: "border_gateway",
        vendor: "Arista",
        model: "7808R3-AI",
        layer: "bgp_evpn",
        mgmtIp: "10.240.0.254",
        asn: 65000,
        portCapacity: "32x800G OSFP",
        status: "online",
        utilizationPct: 41.5,
        posX: 780,
        posY: 260,
        discoveredVia: "BGP-LS + gNMI",
      },
      {
        clusterId: c1.id,
        hostname: "dgx-h200-pod-a",
        role: "gpu_superpod",
        vendor: "NVIDIA",
        model: "DGX H200 SuperPOD (512 GPU)",
        layer: "physical",
        mgmtIp: "10.240.10.10",
        asn: null,
        portCapacity: "8x400G ConnectX-7 / node",
        status: "online",
        utilizationPct: 91.2,
        posX: 160,
        posY: 460,
        discoveredVia: "UFM Telemetry + LLDP",
      },
      {
        clusterId: c1.id,
        hostname: "dgx-h200-pod-b",
        role: "gpu_superpod",
        vendor: "NVIDIA",
        model: "DGX H200 SuperPOD (512 GPU)",
        layer: "physical",
        mgmtIp: "10.240.10.20",
        asn: null,
        portCapacity: "8x400G ConnectX-7 / node",
        status: "online",
        utilizationPct: 87.9,
        posX: 520,
        posY: 460,
        discoveredVia: "UFM Telemetry + LLDP",
      },
    ])
    .returning();

  await db.insert(topologyLinksTable).values([
    {
      clusterId: c1.id,
      sourceNodeId: c1Nodes[0].id,
      targetNodeId: c1Nodes[2].id,
      sourcePort: "ib1/1",
      targetPort: "ib1/33",
      protocol: "InfiniBand NDR",
      speedGbps: 400,
      latencyUs: 0.62,
      utilizationPct: 71.2,
      status: "up",
      layer: "roce_ib",
    },
    {
      clusterId: c1.id,
      sourceNodeId: c1Nodes[0].id,
      targetNodeId: c1Nodes[3].id,
      sourcePort: "ib1/2",
      targetPort: "ib1/33",
      protocol: "InfiniBand NDR",
      speedGbps: 400,
      latencyUs: 0.65,
      utilizationPct: 68.0,
      status: "up",
      layer: "roce_ib",
    },
    {
      clusterId: c1.id,
      sourceNodeId: c1Nodes[1].id,
      targetNodeId: c1Nodes[2].id,
      sourcePort: "ib1/1",
      targetPort: "ib1/34",
      protocol: "InfiniBand NDR",
      speedGbps: 400,
      latencyUs: 0.64,
      utilizationPct: 65.5,
      status: "up",
      layer: "roce_ib",
    },
    {
      clusterId: c1.id,
      sourceNodeId: c1Nodes[1].id,
      targetNodeId: c1Nodes[3].id,
      sourcePort: "ib1/2",
      targetPort: "ib1/34",
      protocol: "InfiniBand NDR",
      speedGbps: 400,
      latencyUs: 0.61,
      utilizationPct: 69.3,
      status: "up",
      layer: "roce_ib",
    },
    {
      clusterId: c1.id,
      sourceNodeId: c1Nodes[1].id,
      targetNodeId: c1Nodes[4].id,
      sourcePort: "eth1/1",
      targetPort: "Et1/1",
      protocol: "BGP-EVPN",
      speedGbps: 800,
      latencyUs: 1.4,
      utilizationPct: 42.1,
      status: "up",
      layer: "bgp_evpn",
    },
    {
      clusterId: c1.id,
      sourceNodeId: c1Nodes[2].id,
      targetNodeId: c1Nodes[5].id,
      sourcePort: "ib1/1-16",
      targetPort: "mlx5_0-7",
      protocol: "InfiniBand NDR",
      speedGbps: 400,
      latencyUs: 0.48,
      utilizationPct: 89.4,
      status: "up",
      layer: "physical",
    },
    {
      clusterId: c1.id,
      sourceNodeId: c1Nodes[3].id,
      targetNodeId: c1Nodes[6].id,
      sourcePort: "ib1/1-16",
      targetPort: "mlx5_0-7",
      protocol: "InfiniBand NDR",
      speedGbps: 400,
      latencyUs: 0.51,
      utilizationPct: 84.7,
      status: "up",
      layer: "physical",
    },
  ]);

  // Seed Topology for Cluster 2 (RoCEv2 800G Clos)
  const c2Nodes = await db
    .insert(topologyNodesTable)
    .values([
      {
        clusterId: c2.id,
        hostname: "roce-spine-01.fra14",
        role: "spine",
        vendor: "Arista",
        model: "7060X6-64PE",
        layer: "bgp_evpn",
        mgmtIp: "10.242.0.11",
        asn: 65200,
        portCapacity: "64x800G OSFP",
        status: "online",
        utilizationPct: 79.5,
        posX: 280,
        posY: 80,
        discoveredVia: "BGP-LS + gNMI",
      },
      {
        clusterId: c2.id,
        hostname: "roce-spine-02.fra14",
        role: "spine",
        vendor: "Arista",
        model: "7060X6-64PE",
        layer: "bgp_evpn",
        mgmtIp: "10.242.0.12",
        asn: 65200,
        portCapacity: "64x800G OSFP",
        status: "degraded",
        utilizationPct: 88.3,
        posX: 620,
        posY: 80,
        discoveredVia: "BGP-LS + gNMI",
      },
      {
        clusterId: c2.id,
        hostname: "roce-leaf-01.fra14",
        role: "leaf",
        vendor: "Arista",
        model: "7060X6-64PE",
        layer: "roce_ib",
        mgmtIp: "10.242.1.11",
        asn: 65201,
        portCapacity: "64x800G OSFP",
        status: "online",
        utilizationPct: 76.2,
        posX: 160,
        posY: 270,
        discoveredVia: "LLDP + gNMI",
      },
      {
        clusterId: c2.id,
        hostname: "roce-leaf-02.fra14",
        role: "leaf",
        vendor: "Cisco",
        model: "Nexus 9364E-SG2",
        layer: "roce_ib",
        mgmtIp: "10.242.1.12",
        asn: 65202,
        portCapacity: "64x800G OSFP",
        status: "degraded",
        utilizationPct: 92.4,
        posX: 580,
        posY: 270,
        discoveredVia: "LLDP + SNMPv3",
      },
      {
        clusterId: c2.id,
        hostname: "b200-rack-cluster-01",
        role: "gpu_superpod",
        vendor: "NVIDIA",
        model: "GB200 NVL72 Pod",
        layer: "physical",
        mgmtIp: "10.242.10.10",
        asn: null,
        portCapacity: "8x400G BlueField-3",
        status: "online",
        utilizationPct: 94.1,
        posX: 370,
        posY: 460,
        discoveredVia: "LLDP + Kubernetes CNI",
      },
    ])
    .returning();

  await db.insert(topologyLinksTable).values([
    {
      clusterId: c2.id,
      sourceNodeId: c2Nodes[0].id,
      targetNodeId: c2Nodes[2].id,
      sourcePort: "Et1/1",
      targetPort: "Et49/1",
      protocol: "RoCEv2 / BGP-EVPN",
      speedGbps: 800,
      latencyUs: 1.15,
      utilizationPct: 76.0,
      status: "up",
      layer: "roce_ib",
    },
    {
      clusterId: c2.id,
      sourceNodeId: c2Nodes[1].id,
      targetNodeId: c2Nodes[3].id,
      sourcePort: "Et2/1",
      targetPort: "Eth1/50",
      protocol: "RoCEv2 / BGP-EVPN",
      speedGbps: 800,
      latencyUs: 3.42,
      utilizationPct: 94.8,
      status: "degraded",
      layer: "roce_ib",
    },
    {
      clusterId: c2.id,
      sourceNodeId: c2Nodes[2].id,
      targetNodeId: c2Nodes[4].id,
      sourcePort: "Et1/1-8",
      targetPort: "ens1f0",
      protocol: "RoCEv2 400G",
      speedGbps: 400,
      latencyUs: 0.92,
      utilizationPct: 88.5,
      status: "up",
      layer: "physical",
    },
    {
      clusterId: c2.id,
      sourceNodeId: c2Nodes[3].id,
      targetNodeId: c2Nodes[4].id,
      sourcePort: "Eth1/1-8",
      targetPort: "ens2f0",
      protocol: "RoCEv2 400G",
      speedGbps: 400,
      latencyUs: 1.88,
      utilizationPct: 91.2,
      status: "degraded",
      layer: "physical",
    },
  ]);

  // Seed Topology for Cluster 3 (TPU v6e 3D Torus + OCS)
  const c3Nodes = await db
    .insert(topologyNodesTable)
    .values([
      {
        clusterId: c3.id,
        hostname: "ocs-optical-01.pdx",
        role: "optical_switch",
        vendor: "Google / Palomar",
        model: "3D MEMS OCS 136x136",
        layer: "physical",
        mgmtIp: "10.244.0.10",
        asn: null,
        portCapacity: "136x400G Optical",
        status: "online",
        utilizationPct: 72.0,
        posX: 400,
        posY: 80,
        discoveredVia: "gNMI Optical Telemetry",
      },
      {
        clusterId: c3.id,
        hostname: "tpu-v6e-slice-a",
        role: "tpu_pod",
        vendor: "Google Cloud",
        model: "TPU v6e 4x4x8 Cube",
        layer: "physical",
        mgmtIp: "10.244.10.11",
        asn: null,
        portCapacity: "4.8 Tbps ICI",
        status: "online",
        utilizationPct: 89.5,
        posX: 160,
        posY: 310,
        discoveredVia: "ICI Fabric Controller",
      },
      {
        clusterId: c3.id,
        hostname: "tpu-v6e-slice-b",
        role: "tpu_pod",
        vendor: "Google Cloud",
        model: "TPU v6e 4x4x8 Cube",
        layer: "physical",
        mgmtIp: "10.244.10.12",
        asn: null,
        portCapacity: "4.8 Tbps ICI",
        status: "online",
        utilizationPct: 86.1,
        posX: 620,
        posY: 310,
        discoveredVia: "ICI Fabric Controller",
      },
      {
        clusterId: c3.id,
        hostname: "dcn-gateway-01.pdx",
        role: "border_gateway",
        vendor: "Juniper",
        model: "PTX10008",
        layer: "bgp_evpn",
        mgmtIp: "10.244.0.254",
        asn: 65400,
        portCapacity: "64x400G ZR+",
        status: "online",
        utilizationPct: 48.0,
        posX: 400,
        posY: 480,
        discoveredVia: "BGP-LS + gNMI",
      },
    ])
    .returning();

  await db.insert(topologyLinksTable).values([
    {
      clusterId: c3.id,
      sourceNodeId: c3Nodes[0].id,
      targetNodeId: c3Nodes[1].id,
      sourcePort: "opt-1/1-16",
      targetPort: "ici-x+",
      protocol: "ICI Optical 3D Torus",
      speedGbps: 400,
      latencyUs: 0.35,
      utilizationPct: 82.0,
      status: "up",
      layer: "physical",
    },
    {
      clusterId: c3.id,
      sourceNodeId: c3Nodes[0].id,
      targetNodeId: c3Nodes[2].id,
      sourcePort: "opt-2/1-16",
      targetPort: "ici-y+",
      protocol: "ICI Optical 3D Torus",
      speedGbps: 400,
      latencyUs: 0.36,
      utilizationPct: 79.4,
      status: "up",
      layer: "physical",
    },
    {
      clusterId: c3.id,
      sourceNodeId: c3Nodes[1].id,
      targetNodeId: c3Nodes[2].id,
      sourcePort: "ici-wrap-z",
      targetPort: "ici-wrap-z",
      protocol: "ICI Wrap-Around",
      speedGbps: 800,
      latencyUs: 0.29,
      utilizationPct: 85.2,
      status: "up",
      layer: "physical",
    },
    {
      clusterId: c3.id,
      sourceNodeId: c3Nodes[1].id,
      targetNodeId: c3Nodes[3].id,
      sourcePort: "dcn0",
      targetPort: "et-0/0/1",
      protocol: "BGP-EVPN",
      speedGbps: 400,
      latencyUs: 1.55,
      utilizationPct: 46.0,
      status: "up",
      layer: "bgp_evpn",
    },
  ]);

  // 3. Seed Autonomous Agent Runs
  await db.insert(agentRunsTable).values([
    {
      clusterId: c1.id,
      clusterName: c1.name,
      agentType: "discovery_mapper",
      title: "Autonomous InfiniBand NDR & LLDP Topology Mapping",
      status: "completed",
      summary: "Discovered 7 fabric elements and 7 active high-speed links across 8 GPU rails; synced Visio VDX & Draw.io diagrams to GitOps.",
      nodesDiscovered: 7,
      linksMapped: 7,
      steps: [
        { step: 1, action: "Probe InfiniBand Subnet Manager", detail: "Queried NVIDIA UFM REST + OpenSM GUID tables on 10.240.0.0/20", status: "completed", durationMs: 420 },
        { step: 2, action: "Correlate LLDP & BGP-LS Neighbors", detail: "Matched 128 OSFP optical ports with DGX H200 ConnectX-7 HCAs", status: "completed", durationMs: 615 },
        { step: 3, action: "Compute Rail-Optimized Graph Layout", detail: "Generated 3-tier Fat-Tree coordinates with zero crossing conflicts", status: "completed", durationMs: 180 },
        { step: 4, action: "Export Visio, Draw.io & Figma Specs", detail: "Published updated .drawio, .vdx, and Figma frame tokens", status: "completed", durationMs: 290 },
      ],
      createdAt: minsAgo(12),
    },
    {
      clusterId: c2.id,
      clusterName: c2.name,
      agentType: "aiops_remediation",
      title: "Predictive ECN/PFC Congestion Analysis",
      status: "completed",
      summary: "Detected microburst PFC pause escalation on roce-leaf-02.fra14; staged dynamic ECN threshold tightening awaiting L4 sign-off.",
      nodesDiscovered: 5,
      linksMapped: 4,
      steps: [
        { step: 1, action: "Ingest gNMI Streaming Telemetry", detail: "Sampled 500ms queue-depth histograms across 64x800G ports", status: "completed", durationMs: 310 },
        { step: 2, action: "Correlate AllReduce Job Stragglers", detail: "Linked Eth1/50 PFC pause frames to 18% step-time degradation", status: "completed", durationMs: 540 },
        { step: 3, action: "Synthesize ECN Policy Adjustment", detail: "Calculated optimal ECN min=120KB max=1200KB for Priority 3", status: "completed", durationMs: 220 },
      ],
      createdAt: minsAgo(28),
    },
    {
      clusterId: c3.id,
      clusterName: c3.name,
      agentType: "config_synthesizer",
      title: "3D Torus OCS Bypass Policy Synthesis",
      status: "completed",
      summary: "Synthesized and validated autonomous optical mirror bypass configuration for TPU v6e 4x4x8 slices.",
      nodesDiscovered: 4,
      linksMapped: 4,
      steps: [
        { step: 1, action: "Parse High-Level Intent", detail: "Extracted sub-20ms fault isolation SLA and 64-way ECMP constraint", status: "completed", durationMs: 190 },
        { step: 2, action: "Run Formal Verification", detail: "Validated zero ICI wrap-around loops and OCS mirror reachability", status: "completed", durationMs: 480 },
      ],
      createdAt: minsAgo(45),
    },
  ]);

  // 4. Seed AIOps Anomalies
  await db.insert(networkAnomaliesTable).values([
    {
      clusterId: c2.id,
      clusterName: c2.name,
      nodeHostname: "roce-leaf-02.fra14",
      severity: "critical",
      category: "RoCEv2 Congestion",
      title: "PFC Pause Frame Storm on Eth1/50 (800G Uplink)",
      description: "Priority 3 lossless queue exceeded 88% buffer watermark during 512-GPU Blackwell AllReduce collective.",
      metricValue: "14,820 PFC pauses/sec · 3.42us RTT",
      predictedImpact: "19% distributed training step-time slowdown within 15 minutes",
      recommendedAction: "Tighten ECN min-threshold from 150KB to 110KB and rebalance ECMP hash seed across spine-01.",
      status: "active",
      remediationLog: null,
      detectedAt: minsAgo(9),
      remediatedAt: null,
    },
    {
      clusterId: c2.id,
      clusterName: c2.name,
      nodeHostname: "roce-spine-02.fra14",
      severity: "warning",
      category: "Optical Degradation",
      title: "OSFP-800G Transceiver Pre-FEC BER Drift (Et2/1)",
      description: "Optical lane 3 Rx power dropped -3.8 dBm over 6 hours; predictive model forecasts transceiver failure in 18 hours.",
      metricValue: "Pre-FEC BER 4.2e-5 · Rx -7.9 dBm",
      predictedImpact: "Unplanned 800G spine link flap causing BGP-EVPN reconvergence",
      recommendedAction: "Gracefully drain traffic via BGP g-shut, isolate Et2/1, and open ServiceNow RMA ticket.",
      status: "active",
      remediationLog: null,
      detectedAt: minsAgo(24),
      remediatedAt: null,
    },
    {
      clusterId: c1.id,
      clusterName: c1.name,
      nodeHostname: "ib-leaf-r1.iad11",
      severity: "warning",
      category: "Config Drift",
      title: "Unauthorized Manual MTU Override Detected",
      description: "Live gNMI state diverged from Intent-Based GitOps baseline on management VLAN interface.",
      metricValue: "Live MTU 1500 vs Intent MTU 9216",
      predictedImpact: "Fragmentation on checkpoint storage sync traffic",
      recommendedAction: "Re-apply intent-verified MTU 9216 configuration and lock NetBox drift baseline.",
      status: "active",
      remediationLog: null,
      detectedAt: minsAgo(41),
      remediatedAt: null,
    },
  ]);

  // 5. Seed Enterprise System Integrations (Visio, Draw.io, Figma + Enterprise Network Stack)
  await db.insert(enterpriseIntegrationsTable).values([
    {
      name: "Microsoft Visio / SharePoint Sync",
      category: "Diagramming & Mapping",
      vendor: "Microsoft",
      protocol: "VDX XML + Graph API",
      endpointUrl: "https://graph.microsoft.com/v1.0/sites/netops-diagrams",
      syncMode: "push_on_discovery",
      status: "connected",
      description: "Automatically exports discovered GPU/TPU fabric maps as structured Visio VDX diagrams with custom device stencils and port metadata.",
      capabilities: ["Auto-Layout VDX Export", "Custom Switch Stencils", "Port & ASN Metadata", "SharePoint Versioning"],
      lastSyncAt: minsAgo(12),
    },
    {
      name: "Draw.io (diagrams.net) GitOps",
      category: "Diagramming & Mapping",
      vendor: "JGraph / diagrams.net",
      protocol: "mxGraph XML + Git Webhook",
      endpointUrl: "https://github.enterprise.local/netops/fabric-maps",
      syncMode: "bidirectional",
      status: "connected",
      description: "Generates live-editable .drawio mxGraph XML topologies on every agent discovery scan and commits diffs to Git repositories.",
      capabilities: [".drawio XML Generation", "Multi-Layer Diagrams", "GitOps PR Diffing", "Telemetry Overlays"],
      lastSyncAt: minsAgo(12),
    },
    {
      name: "Figma Architecture Canvas",
      category: "Diagramming & Mapping",
      vendor: "Figma",
      protocol: "Figma REST API + SVG/JSON Plugin",
      endpointUrl: "https://api.figma.com/v1/files/fabricos-topology-kit",
      syncMode: "push_on_discovery",
      status: "connected",
      description: "Publishes clean vector SVG and Figma Plugin JSON component frames for executive architecture reviews and design-system docs.",
      capabilities: ["Vector SVG Export", "Figma Component JSON", "Design Token Mapping", "Executive Architecture Decks"],
      lastSyncAt: minsAgo(19),
    },
    {
      name: "NetBox DCIM & IPAM",
      category: "Source of Truth (CMDB)",
      vendor: "NetBox Labs",
      protocol: "REST API + GraphQL",
      endpointUrl: "https://netbox.corp.internal/api/",
      syncMode: "bidirectional",
      status: "connected",
      description: "Synchronizes auto-discovered racks, switches, OSFP transceivers, cabling, and IP/ASN allocations as the enterprise source of truth.",
      capabilities: ["Cable & Port Reconciliation", "IPAM / ASN Sync", "Rack Elevation Mapping", "Drift Detection"],
      lastSyncAt: minsAgo(8),
    },
    {
      name: "NVIDIA UFM Enterprise",
      category: "Fabric Controller",
      vendor: "NVIDIA",
      protocol: "UFM REST + Telemetry gRPC",
      endpointUrl: "https://ufm-iad11.corp.internal/ufmRest/",
      syncMode: "streaming",
      status: "connected",
      description: "Streams InfiniBand NDR/XDR Subnet Manager topology graphs, SHARP collective metrics, and optical BER telemetry.",
      capabilities: ["InfiniBand SM Discovery", "Adaptive Routing Control", "SHARP v3 Telemetry", "Port Isolation"],
      lastSyncAt: minsAgo(3),
    },
    {
      name: "Arista CloudVision (CVP)",
      category: "Fabric Controller",
      vendor: "Arista Networks",
      protocol: "gNMI / OpenConfig",
      endpointUrl: "https://cvp-fra14.corp.internal/api/v3/",
      syncMode: "streaming",
      status: "connected",
      description: "Ingests real-time EOS gNMI state for 800G RoCEv2 Clos fabrics and pushes intent-verified BGP-EVPN configlets.",
      capabilities: ["gNMI State Streaming", "BGP-EVPN Configlets", "ECN/PFC Queue Telemetry", "Zero-Touch Provisioning"],
      lastSyncAt: minsAgo(6),
    },
    {
      name: "Cisco NSO (Network Services Orchestrator)",
      category: "Fabric Controller",
      vendor: "Cisco",
      protocol: "NETCONF / YANG",
      endpointUrl: "https://nso.corp.internal:8888/restconf/",
      syncMode: "bidirectional",
      status: "configured",
      description: "Provides multi-vendor transactional NETCONF/YANG configuration rollout with atomic rollback across Nexus and IOS-XR.",
      capabilities: ["NETCONF/YANG Transactions", "Atomic Rollback", "Multi-Vendor NEDs", "Compliance Audits"],
      lastSyncAt: minsAgo(90),
    },
    {
      name: "ServiceNow Enterprise CMDB",
      category: "ITSM & Governance",
      vendor: "ServiceNow",
      protocol: "REST Table API + Webhook",
      endpointUrl: "https://enterprise.service-now.com/api/now/",
      syncMode: "event_driven",
      status: "configured",
      description: "Automates change tickets, optical RMA workflows, and CMDB configuration item (CI) updates for autonomous L4 actions.",
      capabilities: ["Auto-Change Requests", "Optical RMA Ticketing", "CMDB CI Sync", "Audit Trail"],
      lastSyncAt: minsAgo(120),
    },
  ]);

  // 6. Seed 5-Phase Enterprise Integration Blueprint Steps
  await db.insert(integrationPlanStepsTable).values([
    {
      phaseNumber: 1,
      phaseTitle: "Phase 1: Passive Discovery & Source-of-Truth Foundation",
      title: "Deploy Multi-Protocol Read-Only Discovery Collectors",
      description: "Deploy lightweight collector agents across management VRFs to ingest LLDP, CDP, BGP-LS, SNMPv3, gNMI, and InfiniBand Subnet Manager tables without impacting data plane traffic.",
      ownerTeam: "Core Network Engineering",
      targetSystems: ["Arista EOS", "NVIDIA UFM", "Cisco NX-OS", "SONiC"],
      deliverable: "Live 100% physical & L2/L3 adjacency inventory across all GPU/TPU pods",
      status: "completed",
    },
    {
      phaseNumber: 1,
      phaseTitle: "Phase 1: Passive Discovery & Source-of-Truth Foundation",
      title: "Reconcile Discovered Topology with NetBox & ServiceNow CMDB",
      description: "Establish automated reconciliation pipelines comparing live discovered cables, transceivers, and ASNs against NetBox DCIM and ServiceNow CMDB to eliminate stale documentation.",
      ownerTeam: "NetOps & Infrastructure Automation",
      targetSystems: ["NetBox DCIM", "ServiceNow CMDB"],
      deliverable: "Zero-drift enterprise Source of Truth with automated discrepancy alerts",
      status: "completed",
    },
    {
      phaseNumber: 2,
      phaseTitle: "Phase 2: Automated Network Mapping (Visio, Draw.io, Figma)",
      title: "Enable Continuous Diagram-as-Code Generation Pipeline",
      description: "Connect the Autonomous Topology Mapper Agent to automatically emit Draw.io (.drawio), Microsoft Visio (.vdx), and Figma vector frames on every topology change.",
      ownerTeam: "Network Architecture",
      targetSystems: ["Microsoft Visio", "Draw.io GitOps", "Figma"],
      deliverable: "Self-updating multi-layer fabric diagrams committed to Git & SharePoint",
      status: "completed",
    },
    {
      phaseNumber: 2,
      phaseTitle: "Phase 2: Automated Network Mapping (Visio, Draw.io, Figma)",
      title: "Map Logical Overlays & AI Job Collective Paths",
      description: "Overlay BGP-EVPN VXLAN tunnels, RoCEv2 PFC/ECN domains, and Kubernetes/Slurm GPU rail assignments onto physical diagrams for full-stack visibility.",
      ownerTeam: "AI Infrastructure Engineering",
      targetSystems: ["Kubernetes CNI", "Slurm", "Draw.io", "Figma"],
      deliverable: "Layered physical-to-workload topology views for rapid troubleshooting",
      status: "in_progress",
    },
    {
      phaseNumber: 3,
      phaseTitle: "Phase 3: Streaming Telemetry & AIOps Predictive Analytics",
      title: "Stream Sub-Second gNMI & Optical BER Telemetry",
      description: "Replace 5-minute SNMP polling with 500ms gNMI and UFM streaming telemetry capturing queue depths, PFC pauses, ECN marks, and OSFP optical lane power.",
      ownerTeam: "SRE & Observability",
      targetSystems: ["Arista CloudVision", "NVIDIA UFM", "Prometheus"],
      deliverable: "Real-time telemetry lake feeding AIOps anomaly & failure prediction models",
      status: "in_progress",
    },
    {
      phaseNumber: 3,
      phaseTitle: "Phase 3: Streaming Telemetry & AIOps Predictive Analytics",
      title: "Activate Predictive Optical Failure & Congestion Correlation",
      description: "Correlate pre-FEC BER trends and RoCEv2 microbursts with distributed training job step times to alert before link flaps or job stalls occur.",
      ownerTeam: "AIOps Platform Team",
      targetSystems: ["FabricOS AIOps", "ServiceNow"],
      deliverable: "Automated root-cause correlation with >12h advance transceiver failure warning",
      status: "in_progress",
    },
    {
      phaseNumber: 4,
      phaseTitle: "Phase 4: Intent-Based Networking & Guardrailed Config Synthesis",
      title: "Integrate Digital Twin Pre-Flight Verification",
      description: "Validate every AI-synthesized BGP-EVPN, RoCEv2, and InfiniBand config change in an automated pre-flight check (loop detection, MTU symmetry, rail balance) before rollout.",
      ownerTeam: "Network Security & Architecture",
      targetSystems: ["Cisco NSO", "Arista CloudVision", "GitOps CI"],
      deliverable: "Deterministic config verification gate with atomic rollback guarantees",
      status: "not_started",
    },
    {
      phaseNumber: 4,
      phaseTitle: "Phase 4: Intent-Based Networking & Guardrailed Config Synthesis",
      title: "Enable Human-in-the-Loop L3 Conditional Autonomy",
      description: "Allow AI agents to draft config patches, generate updated Visio/Draw.io change maps, and open ServiceNow change tickets for one-click engineer approval.",
      ownerTeam: "NOC & Change Advisory Board",
      targetSystems: ["ServiceNow", "Cisco NSO", "Microsoft Visio"],
      deliverable: "Closed-loop L3 workflow cutting change window prep time by 80%",
      status: "not_started",
    },
    {
      phaseNumber: 5,
      phaseTitle: "Phase 5: L4/L5 Autonomous Self-Healing AI Fabrics",
      title: "Authorize Autonomous L4 Remediation for High-Confidence Faults",
      description: "Permit autonomous agent execution for optical link draining (BGP g-shut), dynamic ECN tuning, and OCS cube bypass with real-time audit logging and instant rollback.",
      ownerTeam: "VP Infrastructure & NetOps",
      targetSystems: ["NVIDIA UFM", "Arista CloudVision", "OCS Controller"],
      deliverable: "Self-healing GPU/TPU fabrics with <15s mean time to isolate faults",
      status: "not_started",
    },
  ]);

  await ensureJuniperAzureSystems();
  seeded = true;
}

async function ensureJuniperAzureSystems(): Promise<void> {
  const now = new Date();
  const minsAgo = (m: number) => new Date(now.getTime() - m * 60_000);

  // 1. Ensure Juniper Apstra & Microsoft Azure Managed Network Fabric integrations exist
  const existingIntegrations = await db.select().from(enterpriseIntegrationsTable);
  const existingNames = new Set(existingIntegrations.map((i) => i.name));

  const toInsertIntegrations = [];
  if (!existingNames.has("Juniper Apstra & Junos Evolved")) {
    toInsertIntegrations.push({
      name: "Juniper Apstra & Junos Evolved",
      category: "Fabric Controller",
      vendor: "Juniper Networks",
      protocol: "Apstra REST + gNMI / JTI",
      endpointUrl: "https://apstra.corp.internal/api/blueprints/",
      syncMode: "bidirectional",
      status: "connected",
      description:
        "Intent-based closed-loop automation for Juniper QFX5240-64OD & PTX10008 AI fabrics with Dynamic Load Balancing (DLB) and JTI streaming telemetry.",
      capabilities: [
        "Apstra Blueprint Sync",
        "Junos Evolved EVPN/DLB",
        "QFX5240 800G Telemetry",
        "Closed-Loop Drift Healing",
      ],
      lastSyncAt: minsAgo(4),
    });
  }
  if (!existingNames.has("Microsoft Azure Managed Network Fabric")) {
    toInsertIntegrations.push({
      name: "Microsoft Azure Managed Network Fabric",
      category: "Cloud AI Fabric",
      vendor: "Microsoft Azure",
      protocol: "ARM / Bicep + Azure SONiC gNMI",
      endpointUrl: "https://management.azure.com/subscriptions/ai-prod/providers/Microsoft.ManagedNetworkFabric/",
      syncMode: "streaming",
      status: "connected",
      description:
        "Manages Azure NDv5 H200/GB200 AI fabrics, ExpressRoute Direct 400G peering, AKS Multus RDMA clusters, and Azure Monitor telemetry.",
      capabilities: [
        "Azure MNF Bicep Synthesis",
        "ExpressRoute Direct 400G",
        "AKS Azure CNI + RDMA",
        "Azure SONiC Telemetry",
      ],
      lastSyncAt: minsAgo(5),
    });
  }

  if (toInsertIntegrations.length > 0) {
    await db.insert(enterpriseIntegrationsTable).values(toInsertIntegrations);
  }

  // 2. Ensure a live Juniper + Azure Hybrid AI Cluster exists for immediate inspection
  const existingClusters = await db.select().from(clustersTable);
  if (!existingClusters.some((c) => c.name === "AZ-EAST2-JUNIPER-04")) {
    const [azCluster] = await db
      .insert(clustersTable)
      .values({
        name: "AZ-EAST2-JUNIPER-04",
        datacenter: "Azure East US 2 + Juniper AI Campus",
        acceleratorType: "NVIDIA H200 SXM (Azure NDv5)",
        acceleratorCount: 1024,
        fabricType: "Azure Managed Fabric + Juniper 800G RoCEv2",
        topologyArchitecture: "2-Tier Juniper QFX5240 Clos + Azure ExpressRoute",
        autonomyLevel: 4,
        healthScore: 99.3,
        status: "healthy",
        bandwidthTbps: 819.2,
        intentPolicy:
          "Juniper QFX5240-64OD 800G DLB RoCEv2 fabric bridged to Microsoft Azure ND96isr_H200_v5 & AKS via redundant PTX10008 ExpressRoute Direct 400G gateways.",
        generatedConfig: "",
        lastMappedAt: minsAgo(5),
      })
      .returning();

    const { config } = synthesizeClusterConfig(
      azCluster,
      azCluster.intentPolicy,
      azCluster.fabricType,
      "Juniper Junos Evolved / Microsoft Azure",
    );
    await db
      .update(clustersTable)
      .set({ generatedConfig: config })
      .where(countEq(azCluster.id));

    const nodes = await db
      .insert(topologyNodesTable)
      .values([
        {
          clusterId: azCluster.id,
          hostname: "junos-spine-01.az-e2",
          role: "spine",
          vendor: "Juniper Networks",
          model: "PTX10008 / QFX5240-64OD",
          layer: "bgp_evpn",
          mgmtIp: "10.248.0.11",
          asn: 65300,
          portCapacity: "64x800G OSFP",
          status: "online",
          utilizationPct: 62.4,
          posX: 250,
          posY: 70,
          discoveredVia: "Juniper Apstra + JTI gNMI",
        },
        {
          clusterId: azCluster.id,
          hostname: "junos-spine-02.az-e2",
          role: "spine",
          vendor: "Juniper Networks",
          model: "PTX10008 / QFX5240-64OD",
          layer: "bgp_evpn",
          mgmtIp: "10.248.0.12",
          asn: 65300,
          portCapacity: "64x800G OSFP",
          status: "online",
          utilizationPct: 59.8,
          posX: 610,
          posY: 70,
          discoveredVia: "Juniper Apstra + JTI gNMI",
        },
        {
          clusterId: azCluster.id,
          hostname: "junos-leaf-r1.az-e2",
          role: "leaf",
          vendor: "Juniper Networks",
          model: "QFX5240-64OD 800G",
          layer: "roce_ib",
          mgmtIp: "10.248.1.11",
          asn: 65301,
          portCapacity: "64x800G OSFP",
          status: "online",
          utilizationPct: 71.0,
          posX: 110,
          posY: 260,
          discoveredVia: "Juniper Apstra + LLDP",
        },
        {
          clusterId: azCluster.id,
          hostname: "junos-leaf-r2.az-e2",
          role: "leaf",
          vendor: "Juniper Networks",
          model: "QFX5240-64OD 800G",
          layer: "roce_ib",
          mgmtIp: "10.248.1.12",
          asn: 65302,
          portCapacity: "64x800G OSFP",
          status: "online",
          utilizationPct: 68.5,
          posX: 430,
          posY: 260,
          discoveredVia: "Juniper Apstra + LLDP",
        },
        {
          clusterId: azCluster.id,
          hostname: "az-expressroute-gw01",
          role: "border_gateway",
          vendor: "Microsoft Azure",
          model: "ExpressRoute Direct 400G",
          layer: "bgp_evpn",
          mgmtIp: "10.248.0.254",
          asn: 12076,
          portCapacity: "2x400G ExpressRoute",
          status: "online",
          utilizationPct: 44.2,
          posX: 760,
          posY: 260,
          discoveredVia: "Azure ARM + BGP-LS",
        },
        {
          clusterId: azCluster.id,
          hostname: "az-nd96-h200-pod-01",
          role: "gpu_superpod",
          vendor: "Microsoft Azure",
          model: "ND96isr_H200_v5 (512 GPU)",
          layer: "physical",
          mgmtIp: "10.248.10.11",
          asn: null,
          portCapacity: "8x400G RDMA / node",
          status: "online",
          utilizationPct: 86.4,
          posX: 180,
          posY: 455,
          discoveredVia: "Azure Managed Fabric",
        },
        {
          clusterId: azCluster.id,
          hostname: "az-nd96-h200-pod-02",
          role: "gpu_superpod",
          vendor: "Microsoft Azure",
          model: "ND96isr_H200_v5 (512 GPU)",
          layer: "physical",
          mgmtIp: "10.248.10.12",
          asn: null,
          portCapacity: "8x400G RDMA / node",
          status: "online",
          utilizationPct: 83.1,
          posX: 520,
          posY: 455,
          discoveredVia: "Azure Managed Fabric",
        },
        {
          clusterId: azCluster.id,
          hostname: "az-aks-rdma-mesh",
          role: "kubernetes",
          vendor: "Microsoft Azure AKS",
          model: "AKS 1.32 + Azure CNI RDMA",
          layer: "kubernetes",
          mgmtIp: "10.248.20.10",
          asn: null,
          portCapacity: "8-Rail SR-IOV RDMA",
          status: "online",
          utilizationPct: 58.0,
          posX: 250,
          posY: 635,
          discoveredVia: "Azure AKS API",
        },
        {
          clusterId: azCluster.id,
          hostname: "az-lustre-cosmos-db",
          role: "database",
          vendor: "Microsoft Azure",
          model: "Managed Lustre + Cosmos Vector",
          layer: "management",
          mgmtIp: "10.248.30.10",
          asn: null,
          portCapacity: "4x400G NVMe-oF",
          status: "online",
          utilizationPct: 49.5,
          posX: 600,
          posY: 635,
          discoveredVia: "Azure Storage CSI",
        },
      ])
      .returning();

    await db.insert(topologyLinksTable).values([
      { clusterId: azCluster.id, sourceNodeId: nodes[0].id, targetNodeId: nodes[2].id, sourcePort: "et-0/0/1", targetPort: "et-0/0/49", protocol: "Juniper EVPN / RoCEv2", speedGbps: 800, latencyUs: 0.92, utilizationPct: 64.0, status: "up", layer: "roce_ib" },
      { clusterId: azCluster.id, sourceNodeId: nodes[0].id, targetNodeId: nodes[3].id, sourcePort: "et-0/0/2", targetPort: "et-0/0/49", protocol: "Juniper EVPN / RoCEv2", speedGbps: 800, latencyUs: 0.94, utilizationPct: 61.5, status: "up", layer: "roce_ib" },
      { clusterId: azCluster.id, sourceNodeId: nodes[1].id, targetNodeId: nodes[2].id, sourcePort: "et-0/0/1", targetPort: "et-0/0/50", protocol: "Juniper EVPN / RoCEv2", speedGbps: 800, latencyUs: 0.91, utilizationPct: 63.2, status: "up", layer: "roce_ib" },
      { clusterId: azCluster.id, sourceNodeId: nodes[1].id, targetNodeId: nodes[3].id, sourcePort: "et-0/0/2", targetPort: "et-0/0/50", protocol: "Juniper EVPN / RoCEv2", speedGbps: 800, latencyUs: 0.95, utilizationPct: 60.8, status: "up", layer: "roce_ib" },
      { clusterId: azCluster.id, sourceNodeId: nodes[1].id, targetNodeId: nodes[4].id, sourcePort: "et-0/0/60", targetPort: "er-port-1", protocol: "Azure ExpressRoute BGP", speedGbps: 400, latencyUs: 1.48, utilizationPct: 45.0, status: "up", layer: "bgp_evpn" },
      { clusterId: azCluster.id, sourceNodeId: nodes[2].id, targetNodeId: nodes[5].id, sourcePort: "et-0/0/1-8", targetPort: "az-rdma0", protocol: "Azure RoCEv2 800G", speedGbps: 800, latencyUs: 0.72, utilizationPct: 84.0, status: "up", layer: "physical" },
      { clusterId: azCluster.id, sourceNodeId: nodes[3].id, targetNodeId: nodes[6].id, sourcePort: "et-0/0/1-8", targetPort: "az-rdma1", protocol: "Azure RoCEv2 800G", speedGbps: 800, latencyUs: 0.74, utilizationPct: 81.2, status: "up", layer: "physical" },
      { clusterId: azCluster.id, sourceNodeId: nodes[5].id, targetNodeId: nodes[7].id, sourcePort: "vf0-7", targetPort: "aks-cni0", protocol: "AKS Azure CNI RDMA", speedGbps: 400, latencyUs: 0.48, utilizationPct: 58.0, status: "up", layer: "kubernetes" },
      { clusterId: azCluster.id, sourceNodeId: nodes[4].id, targetNodeId: nodes[8].id, sourcePort: "er-storage0", targetPort: "lustre-0", protocol: "Azure Managed Lustre", speedGbps: 400, latencyUs: 1.05, utilizationPct: 50.2, status: "up", layer: "management" },
    ]);
  }
}

import { eq } from "drizzle-orm";
function countEq(id: number) {
  return eq(clustersTable.id, id);
}
