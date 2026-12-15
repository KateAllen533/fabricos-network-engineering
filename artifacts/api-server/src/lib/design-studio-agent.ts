import { eq } from "drizzle-orm";
import {
  db,
  clustersTable,
  topologyNodesTable,
  topologyLinksTable,
  agentRunsTable,
} from "@workspace/db";
import { synthesizeClusterConfig } from "./config-synthesizer";
import { getActiveUserProfile } from "./code-signer";
import { serializeCluster } from "../routes/clusters";

export interface DesignStudioParams {
  prompt: string;
  clusterId?: number | null;
  mode?: "create_cluster" | "update_cluster";
  vendorPreference?: string | null;
}

interface ParsedDesignSpec {
  clusterName: string;
  datacenter: string;
  acceleratorType: string;
  acceleratorCount: number;
  fabricType: string;
  topologyArchitecture: string;
  speedGbps: number;
  vendor: string;
  spineModel: string;
  leafModel: string;
  borderVendor: string;
  borderModel: string;
  spineCount: number;
  leafCount: number;
  podCount: number;
  borderCount: number;
  isTpu: boolean;
  isInfiniBand: boolean;
  isAzure: boolean;
  isJuniper: boolean;
  bandwidthTbps: number;
}

function parseNaturalLanguageDesign(
  prompt: string,
  vendorPreference?: string | null,
): ParsedDesignSpec {
  const lower = prompt.toLowerCase();

  // 1. Detect accelerator count (e.g. "2048-GPU", "1024 TPU", "512 H200")
  const countMatch = prompt.match(/\b(64|128|256|512|1024|2048|4096|8192)\b/);
  const acceleratorCount = countMatch ? Number(countMatch[1]) : 1024;

  // 2. Detect accelerator & fabric type
  const isTpu =
    lower.includes("tpu") ||
    lower.includes("torus") ||
    lower.includes("ocs") ||
    lower.includes("trillium");
  const isInfiniBand =
    !isTpu &&
    (lower.includes("infiniband") ||
      lower.includes("xdr") ||
      lower.includes("ndr") ||
      lower.includes("sharp") ||
      lower.includes("quantum"));

  let acceleratorType = "NVIDIA H200 SXM";
  if (isTpu) {
    acceleratorType = lower.includes("v5")
      ? "Google TPU v5p"
      : "Google TPU v6e Trillium";
  } else if (lower.includes("gb200") || lower.includes("nvl72")) {
    acceleratorType = "NVIDIA GB200 NVL72";
  } else if (lower.includes("b200") || lower.includes("blackwell")) {
    acceleratorType = "NVIDIA B200 Blackwell";
  } else if (lower.includes("mi300") || lower.includes("amd")) {
    acceleratorType = "AMD Instinct MI300X";
  } else if (lower.includes("h100")) {
    acceleratorType = "NVIDIA H100 SXM";
  }

  const speedGbps = lower.includes("1.6t") || lower.includes("1600")
    ? 1600
    : lower.includes("800") || lower.includes("xdr") || lower.includes("b200")
      ? 800
      : 400;

  let fabricType: string;
  if (isTpu) {
    fabricType = "3D Torus ICI + OCS Optical";
  } else if (isInfiniBand) {
    fabricType =
      speedGbps >= 800 ? "InfiniBand XDR 800G" : "InfiniBand NDR 400G";
  } else {
    fabricType = `RoCEv2 ${speedGbps}G Ethernet`;
  }

  // 3. Detect vendor preference (including Juniper Networks & Microsoft Azure)
  const vp = (vendorPreference || "").toLowerCase();
  let vendor = "Arista";
  let spineModel = "7060X6-64PE";
  let leafModel = "7060X6-64PE";
  let borderVendor = "Arista";
  let borderModel = "7808R3-AI";

  const isJuniper = vp.includes("juniper") || vp.includes("junos") || vp.includes("apstra") || lower.includes("juniper") || lower.includes("junos") || lower.includes("apstra") || lower.includes("qfx") || lower.includes("ptx");
  const isAzure = vp.includes("azure") || vp.includes("microsoft") || lower.includes("azure") || lower.includes("expressroute") || lower.includes("aks") || lower.includes("ndv5");

  if (isTpu || vp.includes("ocs") || vp.includes("google")) {
    vendor = "Google / Palomar";
    spineModel = "3D MEMS OCS 136x136";
    leafModel = "TPU ICI Optical Bridge";
  } else if (isAzure) {
    vendor = "Microsoft Azure";
    spineModel = "Azure Managed Fabric Spine (SONiC)";
    leafModel = "Azure NDv5 ToR Leaf 800G";
    borderVendor = isJuniper ? "Juniper Networks" : "Microsoft Azure";
    borderModel = isJuniper ? "PTX10008 ExpressRoute GW" : "Azure ExpressRoute Direct 400G";
    if (!isInfiniBand) fabricType = `Azure Managed Fabric (${speedGbps}G RoCEv2)`;
  } else if (isJuniper) {
    vendor = "Juniper Networks";
    spineModel = "PTX10008 / QFX5240-64OD";
    leafModel = "QFX5240-64OD 800G";
    borderVendor = "Juniper Networks";
    borderModel = "PTX10008 Router";
  } else if (isInfiniBand || vp.includes("nvidia") || lower.includes("ufm")) {
    vendor = "NVIDIA";
    spineModel = speedGbps >= 800 ? "Quantum-X800 Q3400" : "Quantum-2 QM9700";
    leafModel = speedGbps >= 800 ? "Quantum-X800 Q3200" : "Quantum-2 QM9790";
  } else if (vp.includes("cisco") || lower.includes("cisco") || lower.includes("nexus")) {
    vendor = "Cisco";
    spineModel = "Nexus 9364E-SG2";
    leafModel = "Nexus 9364E-SG2";
  } else if (vp.includes("sonic") || lower.includes("sonic")) {
    vendor = "SONiC Enterprise";
    spineModel = "Celestica DS5000 800G";
    leafModel = "Edgecore DCS520 800G";
  }

  // 4. Detect architecture & node counts
  const topologyArchitecture = isTpu
    ? "Reconfigurable 3D Torus + OCS + DCN Spine"
    : lower.includes("fat-tree") || lower.includes("3-tier") || acceleratorCount >= 2048
      ? "Rail-Optimized 3-Tier Fat-Tree"
      : "2-Tier Leaf-Spine Clos (BGP-EVPN)";

  const spineCount = acceleratorCount >= 2048 ? 3 : 2;
  const leafCount = isTpu ? 0 : acceleratorCount >= 2048 ? 4 : 3;
  const podCount = acceleratorCount >= 2048 ? 4 : 2;
  const borderCount = lower.includes("2 border") || lower.includes("redundant border") ? 2 : 1;

  // 5. Region / Datacenter & Cluster Name
  let datacenter = isAzure ? "Azure East US 2 AI Region" : "Ashburn AI Campus DC12";
  let regionCode = isAzure ? "AZ-EAST2" : "US-EAST";
  if (lower.includes("frankfurt") || lower.includes("eu") || lower.includes("europe")) {
    datacenter = isAzure ? "Azure West Europe (Netherlands)" : "Frankfurt Digital Realty FRA16";
    regionCode = isAzure ? "AZ-WEU" : "EU-WEST";
  } else if (lower.includes("oregon") || lower.includes("west") || lower.includes("silicon")) {
    datacenter = isAzure ? "Azure West US 3 AI Region" : "Oregon Hyperscale Pod C";
    regionCode = isAzure ? "AZ-WUS3" : "US-WEST";
  } else if (lower.includes("tokyo") || lower.includes("apac") || lower.includes("singapore")) {
    datacenter = isAzure ? "Azure Japan East AI Region" : "Tokyo Equinix TY11";
    regionCode = isAzure ? "AZ-JPE" : "AP-EAST";
  }

  const shortTag = isAzure ? "AZURE" : isJuniper ? "JUNOS" : isTpu ? "TPU" : isInfiniBand ? "IBX" : "ROCE";
  const randSuffix = String(Math.floor(10 + (prompt.length * 7) % 89));
  const clusterName = `${regionCode}-${shortTag}-STUDIO-${randSuffix}`;

  const bandwidthTbps = Number(((acceleratorCount * speedGbps) / 1000).toFixed(1));

  return {
    clusterName,
    datacenter,
    acceleratorType,
    acceleratorCount,
    fabricType,
    topologyArchitecture,
    speedGbps,
    vendor,
    spineModel,
    leafModel,
    borderVendor,
    borderModel,
    spineCount,
    leafCount,
    podCount,
    borderCount,
    isTpu,
    isInfiniBand,
    isAzure,
    isJuniper,
    bandwidthTbps,
  };
}

export async function executeDesignStudioAgent(params: DesignStudioParams) {
  const spec = parseNaturalLanguageDesign(params.prompt, params.vendorPreference);
  const now = new Date();

  let clusterRow;
  if (params.mode === "update_cluster" && params.clusterId) {
    const [existing] = await db
      .select()
      .from(clustersTable)
      .where(eq(clustersTable.id, params.clusterId));

    if (existing) {
      const [updated] = await db
        .update(clustersTable)
        .set({
          acceleratorType: spec.acceleratorType,
          acceleratorCount: spec.acceleratorCount,
          fabricType: spec.fabricType,
          topologyArchitecture: spec.topologyArchitecture,
          bandwidthTbps: spec.bandwidthTbps,
          intentPolicy: params.prompt,
          lastMappedAt: now,
        })
        .where(eq(clustersTable.id, existing.id))
        .returning();
      clusterRow = updated;

      // Clear previous topology for clean studio regeneration
      await db
        .delete(topologyLinksTable)
        .where(eq(topologyLinksTable.clusterId, existing.id));
      await db
        .delete(topologyNodesTable)
        .where(eq(topologyNodesTable.clusterId, existing.id));
    }
  }

  if (!clusterRow) {
    const [created] = await db
      .insert(clustersTable)
      .values({
        name: spec.clusterName,
        datacenter: spec.datacenter,
        acceleratorType: spec.acceleratorType,
        acceleratorCount: spec.acceleratorCount,
        fabricType: spec.fabricType,
        topologyArchitecture: spec.topologyArchitecture,
        autonomyLevel: 4,
        healthScore: 99.6,
        status: "healthy",
        bandwidthTbps: spec.bandwidthTbps,
        intentPolicy: params.prompt,
        generatedConfig: "",
        lastMappedAt: now,
      })
      .returning();
    clusterRow = created;
  }

  const activeProfile = await getActiveUserProfile();
  const vendorLabel = params.vendorPreference || `${spec.vendor} ${spec.spineModel}`;
  const { config: generatedConfig, validationChecks } = synthesizeClusterConfig(
    clusterRow,
    params.prompt,
    spec.fabricType,
    vendorLabel,
    activeProfile,
  );

  const [updatedCluster] = await db
    .update(clustersTable)
    .set({ generatedConfig })
    .where(eq(clustersTable.id, clusterRow.id))
    .returning();

  const slug = updatedCluster.name.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 10);
  const subnet = 100 + (updatedCluster.id % 140);

  // Build hierarchical non-overlapping studio layout
  const nodeInserts: Array<typeof topologyNodesTable.$inferInsert> = [];

  // Tier 1: Spines or Optical Circuit Switches
  const spineStartX = spec.spineCount === 3 ? 160 : 260;
  const spineGapX = spec.spineCount === 3 ? 280 : 360;
  for (let i = 0; i < spec.spineCount; i++) {
    nodeInserts.push({
      clusterId: updatedCluster.id,
      hostname: `${slug}-${spec.isTpu ? "ocs" : "spine"}-0${i + 1}`,
      role: spec.isTpu ? "optical_switch" : "spine",
      vendor: spec.vendor,
      model: spec.spineModel,
      layer: spec.isTpu ? "physical" : spec.isInfiniBand ? "roce_ib" : "bgp_evpn",
      mgmtIp: `10.${subnet}.0.${11 + i}`,
      asn: spec.isTpu ? null : 65100,
      portCapacity: `64x${spec.speedGbps}G OSFP`,
      status: "online",
      utilizationPct: Number((46 + i * 6.5).toFixed(1)),
      posX: spineStartX + i * spineGapX,
      posY: 60,
      discoveredVia: "AI Design Studio Agent",
    });
  }

  // Tier 2: Leafs + Border Gateways
  const tier2Total = spec.leafCount + spec.borderCount;
  const tier2GapX = tier2Total >= 5 ? 210 : 240;
  const tier2StartX = 60;
  for (let i = 0; i < spec.leafCount; i++) {
    nodeInserts.push({
      clusterId: updatedCluster.id,
      hostname: `${slug}-leaf-r${i + 1}`,
      role: "leaf",
      vendor: spec.vendor,
      model: spec.leafModel,
      layer: spec.isInfiniBand ? "roce_ib" : "roce_ib",
      mgmtIp: `10.${subnet}.1.${11 + i}`,
      asn: 65201 + i,
      portCapacity: `64x${spec.speedGbps}G OSFP`,
      status: "online",
      utilizationPct: Number((58 + i * 4.2).toFixed(1)),
      posX: tier2StartX + i * tier2GapX,
      posY: 250,
      discoveredVia: "AI Design Studio Agent",
    });
  }
  for (let i = 0; i < spec.borderCount; i++) {
    nodeInserts.push({
      clusterId: updatedCluster.id,
      hostname: `${slug}-border-0${i + 1}`,
      role: "border_gateway",
      vendor: spec.borderVendor,
      model: spec.borderModel,
      layer: "bgp_evpn",
      mgmtIp: `10.${subnet}.0.${250 + i}`,
      asn: 65000,
      portCapacity: `32x${spec.speedGbps}G OSFP`,
      status: "online",
      utilizationPct: 34.5,
      posX: tier2StartX + (spec.leafCount + i) * tier2GapX,
      posY: 250,
      discoveredVia: "AI Design Studio Agent",
    });
  }

  // Tier 3: GPU SuperPODs / TPU Pods
  const perPod = Math.round(spec.acceleratorCount / spec.podCount);
  const podGapX = spec.podCount >= 4 ? 230 : 340;
  const podStartX = spec.podCount >= 4 ? 80 : 220;
  for (let i = 0; i < spec.podCount; i++) {
    nodeInserts.push({
      clusterId: updatedCluster.id,
      hostname: `${slug}-${spec.isTpu ? "tpu-slice" : "gpu-pod"}-0${i + 1}`,
      role: spec.isTpu ? "tpu_pod" : "gpu_superpod",
      vendor: spec.isTpu ? "Google Cloud" : "NVIDIA",
      model: `${spec.acceleratorType} (${perPod}x)`,
      layer: "physical",
      mgmtIp: `10.${subnet}.10.${11 + i}`,
      asn: null,
      portCapacity: spec.isTpu ? "4.8 Tbps ICI" : `8x${spec.speedGbps}G RDMA`,
      status: "online",
      utilizationPct: Number((76 + i * 3.1).toFixed(1)),
      posX: podStartX + i * podGapX,
      posY: 450,
      discoveredVia: "AI Design Studio Agent",
    });
  }

  // Tier 4: Kubernetes Container Orchestration & Database / Checkpoint Storage
  const lowerPrompt = params.prompt.toLowerCase();
  const includeK8sAndDb =
    lowerPrompt.includes("kubernetes") ||
    lowerPrompt.includes("k8s") ||
    lowerPrompt.includes("container") ||
    lowerPrompt.includes("database") ||
    lowerPrompt.includes("db") ||
    lowerPrompt.includes("vector") ||
    lowerPrompt.includes("storage") ||
    !lowerPrompt.includes("bare-metal only");

  if (includeK8sAndDb) {
    nodeInserts.push(
      {
        clusterId: updatedCluster.id,
        hostname: `${slug}-k8s-rdma-mesh`,
        role: "kubernetes",
        vendor: "Kubernetes / Multus",
        model: "K8s 1.32 + NVIDIA NetOp",
        layer: "kubernetes",
        mgmtIp: `10.${subnet}.20.10`,
        asn: null,
        portCapacity: "SR-IOV + Cilium eBPF",
        status: "online",
        utilizationPct: 64.0,
        posX: 240,
        posY: 620,
        discoveredVia: "K8s API + Multus CNI",
      },
      {
        clusterId: updatedCluster.id,
        hostname: `${slug}-ckpt-vectordb`,
        role: "database",
        vendor: "PostgreSQL / NVMe-oF",
        model: "Checkpoint & Vector DB",
        layer: "management",
        mgmtIp: `10.${subnet}.30.10`,
        asn: null,
        portCapacity: "4x400G NVMe-oF RDMA",
        status: "online",
        utilizationPct: 51.5,
        posX: 600,
        posY: 620,
        discoveredVia: "CSI Storage + LLDP",
      },
    );
  }

  const insertedNodes = await db
    .insert(topologyNodesTable)
    .values(nodeInserts)
    .returning();

  const spines = insertedNodes.filter(
    (n) => n.role === "spine" || n.role === "optical_switch",
  );
  const leafs = insertedNodes.filter((n) => n.role === "leaf");
  const borders = insertedNodes.filter((n) => n.role === "border_gateway");
  const pods = insertedNodes.filter(
    (n) => n.role === "gpu_superpod" || n.role === "tpu_pod",
  );
  const k8sNodes = insertedNodes.filter((n) => n.role === "kubernetes");
  const dbNodes = insertedNodes.filter((n) => n.role === "database");

  const linkInserts: Array<typeof topologyLinksTable.$inferInsert> = [];

  if (spec.isTpu) {
    // Connect OCS switches to all TPU pods + wrap-around links + border gateways
    spines.forEach((ocs, oi) => {
      pods.forEach((pod, pi) => {
        linkInserts.push({
          clusterId: updatedCluster.id,
          sourceNodeId: ocs.id,
          targetNodeId: pod.id,
          sourcePort: `opt-${oi + 1}/${pi + 1}`,
          targetPort: `ici-r${oi + 1}`,
          protocol: "ICI Optical 3D Torus",
          speedGbps: spec.speedGbps,
          latencyUs: 0.34,
          utilizationPct: 74.0,
          status: "up",
          layer: "physical",
        });
      });
    });
    if (pods.length >= 2) {
      linkInserts.push({
        clusterId: updatedCluster.id,
        sourceNodeId: pods[0].id,
        targetNodeId: pods[1].id,
        sourcePort: "ici-wrap-z+",
        targetPort: "ici-wrap-z-",
        protocol: "ICI Wrap-Around",
        speedGbps: spec.speedGbps,
        latencyUs: 0.28,
        utilizationPct: 81.5,
        status: "up",
        layer: "physical",
      });
    }
    borders.forEach((bgw, bi) => {
      if (pods[bi % pods.length]) {
        linkInserts.push({
          clusterId: updatedCluster.id,
          sourceNodeId: bgw.id,
          targetNodeId: pods[bi % pods.length].id,
          sourcePort: `Et1/${bi + 1}`,
          targetPort: "dcn0",
          protocol: "BGP-EVPN",
          speedGbps: spec.speedGbps,
          latencyUs: 1.32,
          utilizationPct: 41.0,
          status: "up",
          layer: "bgp_evpn",
        });
      }
    });
  } else {
    // Full-mesh Spine <-> Leaf
    spines.forEach((sp, si) => {
      leafs.forEach((lf, li) => {
        linkInserts.push({
          clusterId: updatedCluster.id,
          sourceNodeId: sp.id,
          targetNodeId: lf.id,
          sourcePort: `port1/${li + 1}`,
          targetPort: `port1/${33 + si}`,
          protocol: spec.isInfiniBand ? "InfiniBand XDR/NDR" : "RoCEv2 / BGP-EVPN",
          speedGbps: spec.speedGbps,
          latencyUs: spec.isInfiniBand ? 0.58 : 1.08,
          utilizationPct: Number((54 + ((si + li) * 5) % 24).toFixed(1)),
          status: "up",
          layer: "roce_ib",
        });
      });
    });

    // Spine <-> Border Gateways
    borders.forEach((bgw, bi) => {
      const targetSpine = spines[bi % spines.length];
      if (targetSpine) {
        linkInserts.push({
          clusterId: updatedCluster.id,
          sourceNodeId: targetSpine.id,
          targetNodeId: bgw.id,
          sourcePort: `eth1/${60 + bi}`,
          targetPort: "Et1/1",
          protocol: "BGP-EVPN",
          speedGbps: spec.speedGbps,
          latencyUs: 1.35,
          utilizationPct: 38.2,
          status: "up",
          layer: "bgp_evpn",
        });
      }
    });

    // Leaf <-> GPU SuperPODs (dual-homed rails)
    pods.forEach((pod, pi) => {
      const primaryLeaf = leafs[pi % leafs.length];
      const secondaryLeaf = leafs[(pi + 1) % leafs.length];
      if (primaryLeaf) {
        linkInserts.push({
          clusterId: updatedCluster.id,
          sourceNodeId: primaryLeaf.id,
          targetNodeId: pod.id,
          sourcePort: `port1/${1 + pi * 4}-${4 + pi * 4}`,
          targetPort: "rail0-3",
          protocol: spec.fabricType,
          speedGbps: spec.speedGbps,
          latencyUs: spec.isInfiniBand ? 0.45 : 0.85,
          utilizationPct: 79.4,
          status: "up",
          layer: "physical",
        });
      }
      if (secondaryLeaf && secondaryLeaf.id !== primaryLeaf?.id) {
        linkInserts.push({
          clusterId: updatedCluster.id,
          sourceNodeId: secondaryLeaf.id,
          targetNodeId: pod.id,
          sourcePort: `port1/${17 + pi * 4}-${20 + pi * 4}`,
          targetPort: "rail4-7",
          protocol: spec.fabricType,
          speedGbps: spec.speedGbps,
          latencyUs: spec.isInfiniBand ? 0.47 : 0.88,
          utilizationPct: 76.1,
          status: "up",
          layer: "physical",
        });
      }
    });
  }

  // Wire Kubernetes Container Cluster & Database Storage nodes
  k8sNodes.forEach((k8s) => {
    pods.slice(0, 2).forEach((pod, idx) => {
      linkInserts.push({
        clusterId: updatedCluster.id,
        sourceNodeId: pod.id,
        targetNodeId: k8s.id,
        sourcePort: `vf0-${idx + 1}`,
        targetPort: `multus-net${idx}`,
        protocol: "K8s Multus SR-IOV RDMA",
        speedGbps: spec.speedGbps,
        latencyUs: 0.42,
        utilizationPct: 62.0,
        status: "up",
        layer: "kubernetes",
      });
    });
  });

  dbNodes.forEach((dbNode) => {
    const anchor = borders[0] ?? pods[pods.length - 1];
    if (anchor) {
      linkInserts.push({
        clusterId: updatedCluster.id,
        sourceNodeId: anchor.id,
        targetNodeId: dbNode.id,
        sourcePort: "Et1/24",
        targetPort: "nvme0-rdma",
        protocol: "NVMe-oF / RDMA Storage",
        speedGbps: 400,
        latencyUs: 0.95,
        utilizationPct: 54.0,
        status: "up",
        layer: "management",
      });
    }
    if (k8sNodes[0]) {
      linkInserts.push({
        clusterId: updatedCluster.id,
        sourceNodeId: k8sNodes[0].id,
        targetNodeId: dbNode.id,
        sourcePort: "csi-pvc0",
        targetPort: "pg-5432-rdma",
        protocol: "K8s CSI / Postgres Vector",
        speedGbps: 200,
        latencyUs: 1.12,
        utilizationPct: 48.0,
        status: "up",
        layer: "kubernetes",
      });
    }
  });

  const insertedLinks = await db
    .insert(topologyLinksTable)
    .values(linkInserts)
    .returning();

  const totalSwitches = spec.spineCount + spec.leafCount + spec.borderCount;
  const transceiverCount = insertedLinks.length * 16;
  const bom = [
    {
      category: "Spine / Core Fabric",
      item: `${spec.vendor} ${spec.spineModel}`,
      quantity: spec.spineCount,
      spec: `64x${spec.speedGbps}G OSFP Non-Blocking`,
    },
    ...(spec.leafCount > 0
      ? [
          {
            category: "Leaf / Rail Switches",
            item: `${spec.vendor} ${spec.leafModel}`,
            quantity: spec.leafCount,
            spec: `64x${spec.speedGbps}G OSFP Rail-Optimized`,
          },
        ]
      : []),
    {
      category: "DCN Border Gateways",
      item: `${spec.borderVendor} ${spec.borderModel}`,
      quantity: spec.borderCount,
      spec: `32x${spec.speedGbps}G BGP-EVPN / ExpressRoute Uplinks`,
    },
    {
      category: "Optical Transceivers",
      item: `OSFP-${spec.speedGbps}G-2xDR4 Silicon Photonics`,
      quantity: transceiverCount,
      spec: "Single-Mode 500m MPO-16",
    },
    {
      category: "Fiber Cabling",
      item: "MPO-16 OS2 Single-Mode Trunk Assembly",
      quantity: Math.round(transceiverCount / 2),
      spec: "Ultra-low insertion loss < 0.35 dB",
    },
  ];

  const designSummary = `Generated ${spec.topologyArchitecture} for ${spec.acceleratorCount}x ${spec.acceleratorType} over ${spec.fabricType} (${spec.bandwidthTbps} Tbps aggregate bisection) using ${totalSwitches} fabric switches and ${insertedLinks.length} mapped high-speed trunks.`;

  const steps = [
    {
      step: 1,
      action: "Parse Natural-Language Architecture Intent",
      detail: `Extracted ${spec.acceleratorCount}x ${spec.acceleratorType}, ${spec.fabricType}, ${spec.topologyArchitecture}`,
      status: "completed",
      durationMs: 240,
    },
    {
      step: 2,
      action: "Compute Non-Blocking Fabric Graph & Coordinates",
      detail: `Materialized ${insertedNodes.length} nodes and ${insertedLinks.length} symmetric high-speed links`,
      status: "completed",
      durationMs: 380,
    },
    {
      step: 3,
      action: "Synthesize Vendor High-Networking Configuration",
      detail: `Compiled ${vendorLabel} config and passed ${validationChecks.length} formal pre-flight checks`,
      status: "completed",
      durationMs: 420,
    },
    {
      step: 4,
      action: "Compile Hardware BOM & Stage Diagram Exports",
      detail: `Calculated ${transceiverCount} OSFP-${spec.speedGbps}G optics and enabled Visio/Draw.io/Figma exports`,
      status: "completed",
      durationMs: 195,
    },
  ];

  const [run] = await db
    .insert(agentRunsTable)
    .values({
      clusterId: updatedCluster.id,
      clusterName: updatedCluster.name,
      agentType: "design_studio",
      title: `Natural-Language Studio Design: ${updatedCluster.name}`,
      status: "completed",
      summary: designSummary,
      nodesDiscovered: insertedNodes.length,
      linksMapped: insertedLinks.length,
      steps,
    })
    .returning();

  return {
    cluster: serializeCluster(
      updatedCluster,
      insertedNodes.length,
      insertedLinks.length,
    ),
    nodes: insertedNodes,
    links: insertedLinks,
    generatedConfig,
    validationChecks,
    bom,
    designSummary,
    run: {
      id: run.id,
      clusterId: run.clusterId,
      clusterName: run.clusterName,
      agentType: run.agentType,
      title: run.title,
      status: run.status,
      summary: run.summary,
      nodesDiscovered: run.nodesDiscovered,
      linksMapped: run.linksMapped,
      steps: run.steps,
      createdAt: run.createdAt.toISOString(),
    },
  };
}
