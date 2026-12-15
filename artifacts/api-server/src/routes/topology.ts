import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import {
  db,
  clustersTable,
  topologyNodesTable,
  topologyLinksTable,
} from "@workspace/db";
import {
  GetClusterTopologyParams,
  GetClusterTopologyResponse,
  CreateTopologyNodeParams,
  CreateTopologyNodeBody,
  CreateTopologyNodeResponse,
  UpdateTopologyNodeParams,
  UpdateTopologyNodeBody,
  UpdateTopologyNodeResponse,
  DeleteTopologyNodeParams,
  DeleteTopologyNodeResponse,
  CreateTopologyLinkParams,
  CreateTopologyLinkBody,
  CreateTopologyLinkResponse,
  DeleteTopologyLinkParams,
  DeleteTopologyLinkResponse,
  ExportClusterDiagramParams,
  ExportClusterDiagramBody,
  ExportClusterDiagramResponse,
} from "@workspace/api-zod";
import { ensureSeeded } from "../lib/seed";
import { serializeCluster } from "./clusters";
import {
  generateDrawioXml,
  generateVisioVdxXml,
  generateFigmaSvg,
  generateFigmaJson,
} from "../lib/diagram-exporter";

const router: IRouter = Router();

router.get("/clusters/:id/topology", async (req, res): Promise<void> => {
  await ensureSeeded();

  const params = GetClusterTopologyParams.safeParse(req.params);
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

  const totalCapacityGbps = links.reduce((s, l) => s + l.speedGbps, 0);
  const avgLatencyUs =
    links.length > 0
      ? Number(
          (
            links.reduce((s, l) => s + l.latencyUs, 0) / links.length
          ).toFixed(2),
        )
      : 0;
  const degradedLinks = links.filter((l) => l.status !== "up").length;

  res.json(
    GetClusterTopologyResponse.parse({
      cluster: serializeCluster(cluster, nodes.length, links.length),
      nodes,
      links,
      stats: {
        nodeCount: nodes.length,
        linkCount: links.length,
        totalCapacityGbps,
        avgLatencyUs,
        degradedLinks,
      },
    }),
  );
});

router.post("/clusters/:id/nodes", async (req, res): Promise<void> => {
  const params = CreateTopologyNodeParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = CreateTopologyNodeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [node] = await db
    .insert(topologyNodesTable)
    .values({
      clusterId: params.data.id,
      hostname: parsed.data.hostname,
      role: parsed.data.role,
      vendor: parsed.data.vendor,
      model: parsed.data.model,
      layer: parsed.data.layer,
      mgmtIp: parsed.data.mgmtIp,
      asn: parsed.data.asn ?? null,
      portCapacity: parsed.data.portCapacity ?? "64x400G OSFP",
      posX: parsed.data.posX ?? 240,
      posY: parsed.data.posY ?? 220,
      discoveredVia: parsed.data.discoveredVia ?? "Manual / Engineer",
    })
    .returning();

  res.status(201).json(CreateTopologyNodeResponse.parse(node));
});

router.patch("/nodes/:id", async (req, res): Promise<void> => {
  const params = UpdateTopologyNodeParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateTopologyNodeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [node] = await db
    .update(topologyNodesTable)
    .set(parsed.data)
    .where(eq(topologyNodesTable.id, params.data.id))
    .returning();

  if (!node) {
    res.status(404).json({ error: "Node not found" });
    return;
  }

  res.json(UpdateTopologyNodeResponse.parse(node));
});

router.delete("/nodes/:id", async (req, res): Promise<void> => {
  const params = DeleteTopologyNodeParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [deleted] = await db
    .delete(topologyNodesTable)
    .where(eq(topologyNodesTable.id, params.data.id))
    .returning();

  if (!deleted) {
    res.status(404).json({ error: "Node not found" });
    return;
  }

  res.json(DeleteTopologyNodeResponse.parse({ deleted: true, id: deleted.id }));
});

router.post("/clusters/:id/links", async (req, res): Promise<void> => {
  const params = CreateTopologyLinkParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = CreateTopologyLinkBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [link] = await db
    .insert(topologyLinksTable)
    .values({
      clusterId: params.data.id,
      sourceNodeId: parsed.data.sourceNodeId,
      targetNodeId: parsed.data.targetNodeId,
      sourcePort: parsed.data.sourcePort,
      targetPort: parsed.data.targetPort,
      protocol: parsed.data.protocol,
      speedGbps: parsed.data.speedGbps,
      latencyUs: parsed.data.latencyUs ?? 0.75,
      layer: parsed.data.layer ?? "physical",
    })
    .returning();

  res.status(201).json(CreateTopologyLinkResponse.parse(link));
});

router.delete("/links/:id", async (req, res): Promise<void> => {
  const params = DeleteTopologyLinkParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [deleted] = await db
    .delete(topologyLinksTable)
    .where(eq(topologyLinksTable.id, params.data.id))
    .returning();

  if (!deleted) {
    res.status(404).json({ error: "Link not found" });
    return;
  }

  res.json(DeleteTopologyLinkResponse.parse({ deleted: true, id: deleted.id }));
});

router.post("/clusters/:id/export-diagram", async (req, res): Promise<void> => {
  await ensureSeeded();

  const params = ExportClusterDiagramParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = ExportClusterDiagramBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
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

  const [allNodes, allLinks] = await Promise.all([
    db
      .select()
      .from(topologyNodesTable)
      .where(eq(topologyNodesTable.clusterId, cluster.id)),
    db
      .select()
      .from(topologyLinksTable)
      .where(eq(topologyLinksTable.clusterId, cluster.id)),
  ]);

  const layer = parsed.data.layer ?? "all";
  const includeTelemetry = parsed.data.includeTelemetry ?? true;

  const nodes =
    layer === "all"
      ? allNodes
      : allNodes.filter((n) => n.layer === layer || n.layer === "physical");
  const nodeIds = new Set(nodes.map((n) => n.id));
  const links = allLinks.filter(
    (l) =>
      nodeIds.has(l.sourceNodeId) &&
      nodeIds.has(l.targetNodeId) &&
      (layer === "all" || l.layer === layer),
  );

  const safeSlug = cluster.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const format = parsed.data.format;

  let filename: string;
  let mimeType: string;
  let content: string;

  if (format === "drawio") {
    filename = `${safeSlug}-topology.drawio`;
    mimeType = "application/xml";
    content = generateDrawioXml(cluster, nodes, links, includeTelemetry);
  } else if (format === "visio") {
    filename = `${safeSlug}-topology.vdx`;
    mimeType = "application/vnd.visio.xml";
    content = generateVisioVdxXml(cluster, nodes, links, includeTelemetry);
  } else if (format === "figma_svg") {
    filename = `${safeSlug}-figma-map.svg`;
    mimeType = "image/svg+xml";
    content = generateFigmaSvg(cluster, nodes, links, includeTelemetry);
  } else {
    filename = `${safeSlug}-figma-spec.json`;
    mimeType = "application/json";
    content = generateFigmaJson(cluster, nodes, links, includeTelemetry);
  }

  res.json(
    ExportClusterDiagramResponse.parse({
      format,
      filename,
      mimeType,
      content,
      nodeCount: nodes.length,
      linkCount: links.length,
      generatedAt: new Date().toISOString(),
    }),
  );
});

export default router;
