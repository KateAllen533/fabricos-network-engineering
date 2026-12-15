import { Router, type IRouter } from "express";
import {
  db,
  clustersTable,
  topologyNodesTable,
  topologyLinksTable,
  networkAnomaliesTable,
  enterpriseIntegrationsTable,
  integrationPlanStepsTable,
  agentRunsTable,
} from "@workspace/db";
import { desc } from "drizzle-orm";
import { GetDashboardSummaryResponse } from "@workspace/api-zod";
import { ensureSeeded } from "../lib/seed";

const router: IRouter = Router();

router.get("/dashboard/summary", async (_req, res): Promise<void> => {
  await ensureSeeded();

  const [clusters, nodes, links, anomalies, integrations, planSteps, runs] =
    await Promise.all([
      db.select().from(clustersTable),
      db.select().from(topologyNodesTable),
      db.select().from(topologyLinksTable),
      db.select().from(networkAnomaliesTable),
      db.select().from(enterpriseIntegrationsTable),
      db.select().from(integrationPlanStepsTable),
      db
        .select()
        .from(agentRunsTable)
        .orderBy(desc(agentRunsTable.createdAt))
        .limit(1),
    ]);

  const totalAccelerators = clusters.reduce((s, c) => s + c.acceleratorCount, 0);
  const averageHealthScore =
    clusters.length > 0
      ? Number(
          (
            clusters.reduce((s, c) => s + c.healthScore, 0) / clusters.length
          ).toFixed(1),
        )
      : 100;
  const autonomyLevel =
    clusters.length > 0
      ? Math.round(
          clusters.reduce((s, c) => s + c.autonomyLevel, 0) / clusters.length,
        )
      : 3;

  const activeAnomalies = anomalies.filter((a) => a.status === "active").length;
  const connectedIntegrations = integrations.filter(
    (i) => i.status === "connected",
  ).length;
  const completedSteps = planSteps.filter(
    (s) => s.status === "completed",
  ).length;
  const planCompletionPercent =
    planSteps.length > 0
      ? Math.round((completedSteps / planSteps.length) * 100)
      : 0;

  const nodeCountByCluster = new Map<number, number>();
  for (const n of nodes) {
    nodeCountByCluster.set(
      n.clusterId,
      (nodeCountByCluster.get(n.clusterId) ?? 0) + 1,
    );
  }

  const breakdownMap = new Map<
    string,
    { fabricType: string; clusterCount: number; nodeCount: number; acceleratorCount: number }
  >();
  for (const c of clusters) {
    const existing = breakdownMap.get(c.fabricType) ?? {
      fabricType: c.fabricType,
      clusterCount: 0,
      nodeCount: 0,
      acceleratorCount: 0,
    };
    existing.clusterCount += 1;
    existing.nodeCount += nodeCountByCluster.get(c.id) ?? 0;
    existing.acceleratorCount += c.acceleratorCount;
    breakdownMap.set(c.fabricType, existing);
  }

  const payload = {
    totalClusters: clusters.length,
    totalNodes: nodes.length,
    totalLinks: links.length,
    totalAccelerators,
    averageHealthScore,
    autonomyLevel,
    activeAnomalies,
    connectedIntegrations,
    totalIntegrations: integrations.length,
    planCompletionPercent,
    lastDiscoveryAt: runs[0]?.createdAt ? runs[0].createdAt.toISOString() : null,
    fabricBreakdown: Array.from(breakdownMap.values()),
  };

  res.json(GetDashboardSummaryResponse.parse(payload));
});

export default router;
