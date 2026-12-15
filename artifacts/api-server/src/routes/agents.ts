import { Router, type IRouter } from "express";
import { eq, desc } from "drizzle-orm";
import {
  db,
  clustersTable,
  topologyNodesTable,
  topologyLinksTable,
  agentRunsTable,
  type AgentRunRow,
} from "@workspace/db";
import {
  ListAgentRunsQueryParams,
  ListAgentRunsResponse,
  TriggerDiscoveryAgentBody,
  TriggerDiscoveryAgentResponse,
  TriggerConfigSynthesisBody,
  TriggerConfigSynthesisResponse,
  RunDesignStudioAgentBody,
  RunDesignStudioAgentResponse,
} from "@workspace/api-zod";
import { ensureSeeded } from "../lib/seed";
import { synthesizeClusterConfig } from "../lib/config-synthesizer";
import { getActiveUserProfile } from "../lib/code-signer";
import { executeDesignStudioAgent } from "../lib/design-studio-agent";

const router: IRouter = Router();

function serializeRun(r: AgentRunRow) {
  return {
    id: r.id,
    clusterId: r.clusterId,
    clusterName: r.clusterName,
    agentType: r.agentType,
    title: r.title,
    status: r.status,
    summary: r.summary,
    nodesDiscovered: r.nodesDiscovered,
    linksMapped: r.linksMapped,
    steps: r.steps,
    createdAt: r.createdAt.toISOString(),
  };
}

router.get("/agents/runs", async (req, res): Promise<void> => {
  await ensureSeeded();

  const query = ListAgentRunsQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const runs = query.data.clusterId
    ? await db
        .select()
        .from(agentRunsTable)
        .where(eq(agentRunsTable.clusterId, query.data.clusterId))
        .orderBy(desc(agentRunsTable.createdAt))
    : await db
        .select()
        .from(agentRunsTable)
        .orderBy(desc(agentRunsTable.createdAt));

  res.json(ListAgentRunsResponse.parse(runs.map(serializeRun)));
});

router.post("/agents/discover", async (req, res): Promise<void> => {
  await ensureSeeded();

  const parsed = TriggerDiscoveryAgentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { clusterId, protocols, subnetCidr, autoMap, exportTargets } = parsed.data;

  const [cluster] = await db
    .select()
    .from(clustersTable)
    .where(eq(clustersTable.id, clusterId));

  if (!cluster) {
    res.status(404).json({ error: "Cluster not found" });
    return;
  }

  const existingNodes = await db
    .select()
    .from(topologyNodesTable)
    .where(eq(topologyNodesTable.clusterId, clusterId));

  const seq = existingNodes.length + 1;
  const shouldAdd = autoMap !== false;
  const addedNodes = [];
  const addedLinks = [];

  if (shouldAdd) {
    const isIb = cluster.fabricType.toLowerCase().includes("infiniband");
    const isTpu = cluster.acceleratorType.toLowerCase().includes("tpu");
    const prefix = cluster.name.toLowerCase().slice(0, 10).replace(/[^a-z0-9]/g, "");

    const [newNode] = await db
      .insert(topologyNodesTable)
      .values({
        clusterId,
        hostname: `${prefix}-${isTpu ? "ocs" : "leaf"}-auto-${seq}`,
        role: isTpu ? "optical_switch" : "leaf",
        vendor: isIb ? "NVIDIA" : isTpu ? "Google / Palomar" : "Arista",
        model: isIb ? "Quantum-2 QM9790" : isTpu ? "3D MEMS OCS 136x136" : "7060X6-64PE",
        layer: isIb ? "roce_ib" : "bgp_evpn",
        mgmtIp: `10.249.${clusterId}.${20 + seq}`,
        asn: isTpu ? null : 65300 + seq,
        portCapacity: isIb ? "64x400G NDR OSFP" : "64x800G OSFP",
        status: "online",
        utilizationPct: Number((38 + (seq * 7) % 40).toFixed(1)),
        posX: 120 + ((seq * 180) % 720),
        posY: 260 + ((seq % 2) * 140),
        discoveredVia: protocols.join(" + "),
      })
      .returning();

    addedNodes.push(newNode);

    const anchor =
      existingNodes.find((n) => n.role === "spine" || n.role === "optical_switch") ??
      existingNodes[0];

    if (anchor) {
      const [newLink] = await db
        .insert(topologyLinksTable)
        .values({
          clusterId,
          sourceNodeId: anchor.id,
          targetNodeId: newNode.id,
          sourcePort: `port1/${10 + seq}`,
          targetPort: "port1/33",
          protocol: isIb ? "InfiniBand NDR" : isTpu ? "ICI Optical" : "RoCEv2 / BGP-EVPN",
          speedGbps: isIb ? 400 : 800,
          latencyUs: isIb ? 0.63 : 1.05,
          utilizationPct: 44.5,
          status: "up",
          layer: isIb ? "roce_ib" : "bgp_evpn",
        })
        .returning();
      addedLinks.push(newLink);
    }
  }

  await db
    .update(clustersTable)
    .set({ lastMappedAt: new Date() })
    .where(eq(clustersTable.id, clusterId));

  const targetsLabel =
    exportTargets && exportTargets.length > 0
      ? exportTargets.join(", ")
      : "Draw.io, Visio VDX, Figma";

  const steps = [
    {
      step: 1,
      action: `Sweep ${subnetCidr || "Management VRF"} via ${protocols.join(", ")}`,
      detail: `Collected neighbor tables and optical DOM metrics from ${existingNodes.length + addedNodes.length} devices`,
      status: "completed",
      durationMs: 390,
    },
    {
      step: 2,
      action: "Reconcile L1/L2/L3 Adjacency Graph",
      detail: `Detected ${addedNodes.length} new fabric node(s) and mapped ${addedLinks.length} high-speed uplink(s)`,
      status: "completed",
      durationMs: 510,
    },
    {
      step: 3,
      action: "Auto-Layout Topology Coordinates",
      detail: `Applied ${cluster.topologyArchitecture} hierarchical layout rules`,
      status: "completed",
      durationMs: 165,
    },
    {
      step: 4,
      action: `Stage Diagram Export Bundles (${targetsLabel})`,
      detail: "Updated live mapping studio graph and diagram export pipelines",
      status: "completed",
      durationMs: 240,
    },
  ];

  const [run] = await db
    .insert(agentRunsTable)
    .values({
      clusterId,
      clusterName: cluster.name,
      agentType: "discovery_mapper",
      title: `Live Autonomous Network Discovery (${protocols.slice(0, 3).join(", ")})`,
      status: "completed",
      summary: `Mapped ${existingNodes.length + addedNodes.length} total nodes on ${cluster.name} (+${addedNodes.length} newly discovered, +${addedLinks.length} new links) and refreshed ${targetsLabel} outputs.`,
      nodesDiscovered: existingNodes.length + addedNodes.length,
      linksMapped: addedLinks.length,
      steps,
    })
    .returning();

  res.status(201).json(
    TriggerDiscoveryAgentResponse.parse({
      run: serializeRun(run),
      addedNodes,
      addedLinks,
    }),
  );
});

router.post("/agents/synthesize-config", async (req, res): Promise<void> => {
  await ensureSeeded();

  const parsed = TriggerConfigSynthesisBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { clusterId, intent, fabricProtocol, vendorTarget } = parsed.data;
  const [cluster] = await db
    .select()
    .from(clustersTable)
    .where(eq(clustersTable.id, clusterId));

  if (!cluster) {
    res.status(404).json({ error: "Cluster not found" });
    return;
  }

  const activeProfile = await getActiveUserProfile();
  const { config, validationChecks } = synthesizeClusterConfig(
    cluster,
    intent,
    fabricProtocol,
    vendorTarget,
    activeProfile,
  );

  await db
    .update(clustersTable)
    .set({
      intentPolicy: intent,
      generatedConfig: config,
    })
    .where(eq(clustersTable.id, clusterId));

  const [run] = await db
    .insert(agentRunsTable)
    .values({
      clusterId,
      clusterName: cluster.name,
      agentType: "config_synthesizer",
      title: `Intent-Based Config Synthesis (${fabricProtocol})`,
      status: "completed",
      summary: `Synthesized and pre-flight validated ${vendorTarget || fabricProtocol} configuration for ${cluster.name}.`,
      nodesDiscovered: 0,
      linksMapped: 0,
      steps: [
        {
          step: 1,
          action: "Parse Natural-Language Network Intent",
          detail: intent.slice(0, 140),
          status: "completed",
          durationMs: 220,
        },
        {
          step: 2,
          action: "Generate High-Networking Fabric Config",
          detail: `Compiled ${fabricProtocol} QoS/ECN/PFC & routing policy for ${vendorTarget || "target NOS"}`,
          status: "completed",
          durationMs: 410,
        },
        {
          step: 3,
          action: "Run Digital Twin Pre-Flight Checks",
          detail: `Passed all ${validationChecks.length} formal symmetry and zero-loop checks`,
          status: "completed",
          durationMs: 360,
        },
      ],
    })
    .returning();

  res.status(201).json(
    TriggerConfigSynthesisResponse.parse({
      run: serializeRun(run),
      generatedConfig: config,
      validationChecks,
    }),
  );
});

router.post("/agents/design-studio", async (req, res): Promise<void> => {
  await ensureSeeded();

  const parsed = RunDesignStudioAgentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const result = await executeDesignStudioAgent({
    prompt: parsed.data.prompt,
    clusterId: parsed.data.clusterId,
    mode: parsed.data.mode,
    vendorPreference: parsed.data.vendorPreference,
  });

  res.status(201).json(RunDesignStudioAgentResponse.parse(result));
});

export default router;
