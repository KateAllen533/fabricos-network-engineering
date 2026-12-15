import { Router, type IRouter } from "express";
import { eq, desc } from "drizzle-orm";
import {
  db,
  clustersTable,
  topologyNodesTable,
  topologyLinksTable,
  type ClusterRow,
} from "@workspace/db";
import {
  ListClustersResponse,
  CreateClusterBody,
  CreateClusterResponse,
  GetClusterParams,
  GetClusterResponse,
  UpdateClusterParams,
  UpdateClusterBody,
  UpdateClusterResponse,
  DeleteClusterParams,
  DeleteClusterResponse,
} from "@workspace/api-zod";
import { ensureSeeded } from "../lib/seed";
import { synthesizeClusterConfig } from "../lib/config-synthesizer";

const router: IRouter = Router();

export function serializeCluster(
  c: ClusterRow,
  nodeCount: number,
  linkCount: number,
) {
  return {
    id: c.id,
    name: c.name,
    datacenter: c.datacenter,
    acceleratorType: c.acceleratorType,
    acceleratorCount: c.acceleratorCount,
    fabricType: c.fabricType,
    topologyArchitecture: c.topologyArchitecture,
    autonomyLevel: c.autonomyLevel,
    healthScore: c.healthScore,
    status: c.status,
    bandwidthTbps: c.bandwidthTbps,
    intentPolicy: c.intentPolicy,
    generatedConfig: c.generatedConfig,
    lastMappedAt: c.lastMappedAt ? c.lastMappedAt.toISOString() : null,
    nodeCount,
    linkCount,
    createdAt: c.createdAt.toISOString(),
  };
}

router.get("/clusters", async (_req, res): Promise<void> => {
  await ensureSeeded();

  const [clusters, nodes, links] = await Promise.all([
    db.select().from(clustersTable).orderBy(desc(clustersTable.createdAt)),
    db.select().from(topologyNodesTable),
    db.select().from(topologyLinksTable),
  ]);

  const nodeCounts = new Map<number, number>();
  for (const n of nodes) {
    nodeCounts.set(n.clusterId, (nodeCounts.get(n.clusterId) ?? 0) + 1);
  }
  const linkCounts = new Map<number, number>();
  for (const l of links) {
    linkCounts.set(l.clusterId, (linkCounts.get(l.clusterId) ?? 0) + 1);
  }

  const result = clusters.map((c) =>
    serializeCluster(c, nodeCounts.get(c.id) ?? 0, linkCounts.get(c.id) ?? 0),
  );
  res.json(ListClustersResponse.parse(result));
});

router.post("/clusters", async (req, res): Promise<void> => {
  await ensureSeeded();

  const parsed = CreateClusterBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const d = parsed.data;
  const intent =
    d.intentPolicy ||
    `Autonomous ${d.fabricType} ${d.topologyArchitecture} fabric for ${d.acceleratorCount}x ${d.acceleratorType}.`;

  const [created] = await db
    .insert(clustersTable)
    .values({
      name: d.name,
      datacenter: d.datacenter,
      acceleratorType: d.acceleratorType,
      acceleratorCount: d.acceleratorCount,
      fabricType: d.fabricType,
      topologyArchitecture: d.topologyArchitecture,
      autonomyLevel: d.autonomyLevel ?? 3,
      bandwidthTbps: d.bandwidthTbps ?? Number(((d.acceleratorCount * 0.4)).toFixed(1)),
      intentPolicy: intent,
      generatedConfig: "",
      lastMappedAt: new Date(),
    })
    .returning();

  const { config } = synthesizeClusterConfig(created, intent, created.fabricType);
  const [updated] = await db
    .update(clustersTable)
    .set({ generatedConfig: config })
    .where(eq(clustersTable.id, created.id))
    .returning();

  // Auto-seed starter spine/leaf/pod nodes so the Topology Studio isn't blank
  const starterNodes = await db
    .insert(topologyNodesTable)
    .values([
      {
        clusterId: created.id,
        hostname: `${created.name.toLowerCase().slice(0, 12)}-spine-01`,
        role: "spine",
        vendor: created.fabricType.toLowerCase().includes("infiniband") ? "NVIDIA" : "Arista",
        model: created.fabricType.toLowerCase().includes("infiniband") ? "Quantum-2 QM9700" : "7060X6-64PE",
        layer: "roce_ib",
        mgmtIp: `10.248.${created.id}.11`,
        asn: 65500 + created.id,
        portCapacity: "64x800G OSFP",
        status: "online",
        utilizationPct: 45.0,
        posX: 380,
        posY: 80,
        discoveredVia: "Autonomous Onboarding",
      },
      {
        clusterId: created.id,
        hostname: `${created.name.toLowerCase().slice(0, 12)}-leaf-01`,
        role: "leaf",
        vendor: created.fabricType.toLowerCase().includes("infiniband") ? "NVIDIA" : "Arista",
        model: created.fabricType.toLowerCase().includes("infiniband") ? "Quantum-2 QM9790" : "7060X6-64PE",
        layer: "roce_ib",
        mgmtIp: `10.248.${created.id}.21`,
        asn: 65600 + created.id,
        portCapacity: "64x400G OSFP",
        status: "online",
        utilizationPct: 52.0,
        posX: 380,
        posY: 260,
        discoveredVia: "Autonomous Onboarding",
      },
      {
        clusterId: created.id,
        hostname: `${created.name.toLowerCase().slice(0, 12)}-pod-01`,
        role: created.acceleratorType.toLowerCase().includes("tpu") ? "tpu_pod" : "gpu_superpod",
        vendor: created.acceleratorType.toLowerCase().includes("tpu") ? "Google Cloud" : "NVIDIA",
        model: `${created.acceleratorType} (${created.acceleratorCount}x)`,
        layer: "physical",
        mgmtIp: `10.248.${created.id}.101`,
        asn: null,
        portCapacity: "8x400G RDMA",
        status: "online",
        utilizationPct: 68.0,
        posX: 380,
        posY: 440,
        discoveredVia: "Autonomous Onboarding",
      },
    ])
    .returning();

  await db.insert(topologyLinksTable).values([
    {
      clusterId: created.id,
      sourceNodeId: starterNodes[0].id,
      targetNodeId: starterNodes[1].id,
      sourcePort: "port1/1",
      targetPort: "port1/33",
      protocol: created.fabricType,
      speedGbps: 800,
      latencyUs: 0.78,
      utilizationPct: 48.0,
      status: "up",
      layer: "roce_ib",
    },
    {
      clusterId: created.id,
      sourceNodeId: starterNodes[1].id,
      targetNodeId: starterNodes[2].id,
      sourcePort: "port1/1-8",
      targetPort: "nic0-7",
      protocol: created.fabricType,
      speedGbps: 400,
      latencyUs: 0.55,
      utilizationPct: 62.0,
      status: "up",
      layer: "physical",
    },
  ]);

  res.status(201).json(CreateClusterResponse.parse(serializeCluster(updated, 3, 2)));
});

router.get("/clusters/:id", async (req, res): Promise<void> => {
  await ensureSeeded();

  const params = GetClusterParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [cluster] = await db
    .select()
    .from(clustersTable)
    .where(eq(clustersTable.id, params.data.id));

  if (!cluster) {
    res.status(404).json({ error: "Cluster not found" });
    return;
  }

  const [nodes, links] = await Promise.all([
    db
      .select()
      .from(topologyNodesTable)
      .where(eq(topologyNodesTable.clusterId, cluster.id)),
    db
      .select()
      .from(topologyLinksTable)
      .where(eq(topologyLinksTable.clusterId, cluster.id)),
  ]);

  res.json(
    GetClusterResponse.parse(
      serializeCluster(cluster, nodes.length, links.length),
    ),
  );
});

router.patch("/clusters/:id", async (req, res): Promise<void> => {
  const params = UpdateClusterParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateClusterBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [updated] = await db
    .update(clustersTable)
    .set(parsed.data)
    .where(eq(clustersTable.id, params.data.id))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Cluster not found" });
    return;
  }

  const [nodes, links] = await Promise.all([
    db
      .select()
      .from(topologyNodesTable)
      .where(eq(topologyNodesTable.clusterId, updated.id)),
    db
      .select()
      .from(topologyLinksTable)
      .where(eq(topologyLinksTable.clusterId, updated.id)),
  ]);

  res.json(
    UpdateClusterResponse.parse(
      serializeCluster(updated, nodes.length, links.length),
    ),
  );
});

router.delete("/clusters/:id", async (req, res): Promise<void> => {
  const params = DeleteClusterParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [deleted] = await db
    .delete(clustersTable)
    .where(eq(clustersTable.id, params.data.id))
    .returning();

  if (!deleted) {
    res.status(404).json({ error: "Cluster not found" });
    return;
  }

  res.json(DeleteClusterResponse.parse({ deleted: true, id: deleted.id }));
});

export default router;
