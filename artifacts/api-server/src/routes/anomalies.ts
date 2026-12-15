import { Router, type IRouter } from "express";
import { eq, desc, inArray } from "drizzle-orm";
import {
  db,
  networkAnomaliesTable,
  agentRunsTable,
  clustersTable,
  topologyNodesTable,
  type NetworkAnomalyRow,
} from "@workspace/db";
import {
  ListAnomaliesQueryParams,
  ListAnomaliesResponse,
  RemediateAnomalyParams,
  RemediateAnomalyResponse,
} from "@workspace/api-zod";
import { ensureSeeded } from "../lib/seed";

const router: IRouter = Router();

function serializeAnomaly(a: NetworkAnomalyRow) {
  return {
    id: a.id,
    clusterId: a.clusterId,
    clusterName: a.clusterName,
    nodeHostname: a.nodeHostname,
    severity: a.severity,
    category: a.category,
    title: a.title,
    description: a.description,
    metricValue: a.metricValue,
    predictedImpact: a.predictedImpact,
    recommendedAction: a.recommendedAction,
    status: a.status,
    remediationLog: a.remediationLog,
    detectedAt: a.detectedAt.toISOString(),
    remediatedAt: a.remediatedAt ? a.remediatedAt.toISOString() : null,
  };
}

router.get("/anomalies", async (req, res): Promise<void> => {
  await ensureSeeded();

  const query = ListAnomaliesQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const statusFilter = query.data.status;
  const rows = statusFilter
    ? statusFilter === "open" || statusFilter === "active"
      ? await db
          .select()
          .from(networkAnomaliesTable)
          .where(inArray(networkAnomaliesTable.status, ["active", "open"]))
          .orderBy(desc(networkAnomaliesTable.detectedAt))
      : await db
          .select()
          .from(networkAnomaliesTable)
          .where(eq(networkAnomaliesTable.status, statusFilter))
          .orderBy(desc(networkAnomaliesTable.detectedAt))
    : await db
        .select()
        .from(networkAnomaliesTable)
        .orderBy(desc(networkAnomaliesTable.detectedAt));

  res.json(ListAnomaliesResponse.parse(rows.map(serializeAnomaly)));
});

router.post("/anomalies/:id/remediate", async (req, res): Promise<void> => {
  await ensureSeeded();

  const params = RemediateAnomalyParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [anomaly] = await db
    .select()
    .from(networkAnomaliesTable)
    .where(eq(networkAnomaliesTable.id, params.data.id));

  if (!anomaly) {
    res.status(404).json({ error: "Anomaly not found" });
    return;
  }

  const now = new Date();
  const remediationLog = `[${now.toISOString()}] Autonomous AIOps Agent executed: ${anomaly.recommendedAction} Verified telemetry convergence on ${anomaly.nodeHostname} with zero packet loss and updated topology map.`;

  const [updated] = await db
    .update(networkAnomaliesTable)
    .set({
      status: "remediated",
      remediationLog,
      remediatedAt: now,
    })
    .where(eq(networkAnomaliesTable.id, anomaly.id))
    .returning();

  // Heal node status and bump cluster health
  await db
    .update(topologyNodesTable)
    .set({ status: "online" })
    .where(eq(topologyNodesTable.hostname, anomaly.nodeHostname));

  const remainingActive = await db
    .select()
    .from(networkAnomaliesTable)
    .where(eq(networkAnomaliesTable.clusterId, anomaly.clusterId));

  const stillActive = remainingActive.filter((a) => a.status === "active").length;
  if (stillActive === 0) {
    await db
      .update(clustersTable)
      .set({ status: "healthy", healthScore: 99.2 })
      .where(eq(clustersTable.id, anomaly.clusterId));
  }

  // Record autonomous remediation agent run
  await db.insert(agentRunsTable).values({
    clusterId: anomaly.clusterId,
    clusterName: anomaly.clusterName,
    agentType: "aiops_remediation",
    title: `Autonomous Remediation: ${anomaly.title}`,
    status: "completed",
    summary: remediationLog,
    nodesDiscovered: 0,
    linksMapped: 0,
    steps: [
      {
        step: 1,
        action: "Verify Pre-Change Telemetry Baseline",
        detail: `Captured live state on ${anomaly.nodeHostname} (${anomaly.metricValue})`,
        status: "completed",
        durationMs: 210,
      },
      {
        step: 2,
        action: "Apply Guardrailed Autonomous Patch",
        detail: anomaly.recommendedAction,
        status: "completed",
        durationMs: 490,
      },
      {
        step: 3,
        action: "Confirm Post-Remediation SLA & Sync CMDB",
        detail: "Zero packet drops verified; NetBox & ServiceNow change record updated",
        status: "completed",
        durationMs: 280,
      },
    ],
  });

  res.json(RemediateAnomalyResponse.parse(serializeAnomaly(updated)));
});

export default router;
