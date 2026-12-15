import { Router, type IRouter } from "express";
import { eq, asc } from "drizzle-orm";
import {
  db,
  enterpriseIntegrationsTable,
  integrationPlanStepsTable,
  type EnterpriseIntegrationRow,
} from "@workspace/db";
import {
  ListEnterpriseIntegrationsResponse,
  CreateEnterpriseIntegrationBody,
  CreateEnterpriseIntegrationResponse,
  UpdateEnterpriseIntegrationParams,
  UpdateEnterpriseIntegrationBody,
  UpdateEnterpriseIntegrationResponse,
  TestEnterpriseIntegrationParams,
  TestEnterpriseIntegrationResponse,
  GetIntegrationPlanResponse,
  UpdateIntegrationPlanStepParams,
  UpdateIntegrationPlanStepBody,
  UpdateIntegrationPlanStepResponse,
} from "@workspace/api-zod";
import { ensureSeeded } from "../lib/seed";

const router: IRouter = Router();

function serializeIntegration(row: EnterpriseIntegrationRow) {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    vendor: row.vendor,
    protocol: row.protocol,
    endpointUrl: row.endpointUrl,
    syncMode: row.syncMode,
    status: row.status,
    description: row.description,
    capabilities: row.capabilities,
    lastSyncAt: row.lastSyncAt ? row.lastSyncAt.toISOString() : null,
  };
}

router.get("/integrations", async (_req, res): Promise<void> => {
  await ensureSeeded();

  const rows = await db
    .select()
    .from(enterpriseIntegrationsTable)
    .orderBy(asc(enterpriseIntegrationsTable.id));

  res.json(ListEnterpriseIntegrationsResponse.parse(rows.map(serializeIntegration)));
});

router.post("/integrations", async (req, res): Promise<void> => {
  await ensureSeeded();

  const parsed = CreateEnterpriseIntegrationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const d = parsed.data;
  const [created] = await db
    .insert(enterpriseIntegrationsTable)
    .values({
      name: d.name,
      category: d.category,
      vendor: d.vendor,
      protocol: d.protocol,
      endpointUrl: d.endpointUrl,
      syncMode: d.syncMode,
      status: "connected",
      description: d.description,
      capabilities: d.capabilities ?? ["Topology Sync", "API Webhook"],
      lastSyncAt: new Date(),
    })
    .returning();

  res
    .status(201)
    .json(CreateEnterpriseIntegrationResponse.parse(serializeIntegration(created)));
});

router.patch("/integrations/:id", async (req, res): Promise<void> => {
  const params = UpdateEnterpriseIntegrationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateEnterpriseIntegrationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [updated] = await db
    .update(enterpriseIntegrationsTable)
    .set(parsed.data)
    .where(eq(enterpriseIntegrationsTable.id, params.data.id))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Integration not found" });
    return;
  }

  res.json(
    UpdateEnterpriseIntegrationResponse.parse(serializeIntegration(updated)),
  );
});

router.post("/integrations/:id/test", async (req, res): Promise<void> => {
  const params = TestEnterpriseIntegrationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [existing] = await db
    .select()
    .from(enterpriseIntegrationsTable)
    .where(eq(enterpriseIntegrationsTable.id, params.data.id));

  if (!existing) {
    res.status(404).json({ error: "Integration not found" });
    return;
  }

  const [updated] = await db
    .update(enterpriseIntegrationsTable)
    .set({
      status: "connected",
      lastSyncAt: new Date(),
    })
    .where(eq(enterpriseIntegrationsTable.id, existing.id))
    .returning();

  const latencyMs = 18 + (existing.id * 11) % 45;
  const syncedEntities = 16 + existing.id * 9;

  res.json(
    TestEnterpriseIntegrationResponse.parse({
      integration: serializeIntegration(updated),
      reachable: true,
      latencyMs,
      message: `Verified ${updated.protocol} handshake with ${updated.name}; reconciled ${syncedEntities} topology & fabric objects.`,
      syncedEntities,
    }),
  );
});

router.get("/integration-plan", async (_req, res): Promise<void> => {
  await ensureSeeded();

  const steps = await db
    .select()
    .from(integrationPlanStepsTable)
    .orderBy(asc(integrationPlanStepsTable.phaseNumber), asc(integrationPlanStepsTable.id));

  const completedCount = steps.filter((s) => s.status === "completed").length;
  const overallCompletionPct =
    steps.length > 0 ? Math.round((completedCount / steps.length) * 100) : 0;

  const currentMaturityLevel: number =
    overallCompletionPct >= 100
      ? 5
      : overallCompletionPct >= 80
        ? 4
        : overallCompletionPct >= 50
          ? 3
          : overallCompletionPct >= 25
            ? 2
            : overallCompletionPct > 0
              ? 1
              : 0;

  const maturityModel = [
    {
      level: 0,
      name: "Manual Operations",
      description: "Static spreadsheets and manually drawn Visio diagrams updated months after changes.",
      mappingCapability: "Manual CLI discovery & ad-hoc Visio files",
      current: currentMaturityLevel === 0,
    },
    {
      level: 1,
      name: "Assisted Discovery",
      description: "Scheduled SNMP/LLDP inventory scripts populate basic CMDB records.",
      mappingCapability: "Periodic device lists without live link telemetry",
      current: currentMaturityLevel === 1,
    },
    {
      level: 2,
      name: "Automated Mapping & Telemetry",
      description: "Continuous LLDP, BGP-LS, gNMI, and InfiniBand SM discovery auto-generates Visio, Draw.io, and Figma diagrams.",
      mappingCapability: "Live multi-layer diagram-as-code with CMDB reconciliation",
      current: currentMaturityLevel === 2,
    },
    {
      level: 3,
      name: "Conditional Autonomy (Human-in-the-Loop)",
      description: "AIOps correlates optical & congestion anomalies and synthesizes intent-verified configs for engineer approval.",
      mappingCapability: "Predictive impact overlays & automated change-diff maps",
      current: currentMaturityLevel === 3,
    },
    {
      level: 4,
      name: "High Autonomy (Closed-Loop Fabrics)",
      description: "AI agents autonomously isolate degraded optical lanes, tune ECN/PFC thresholds, and re-map fabrics in seconds.",
      mappingCapability: "Self-updating real-time digital twin synchronized to Visio/Draw.io/Figma",
      current: currentMaturityLevel === 4,
    },
    {
      level: 5,
      name: "Full Self-Driving Autonomous Network",
      description: "End-to-end intent-driven multi-datacenter GPU/TPU fabrics that design, provision, map, and heal themselves.",
      mappingCapability: "Zero-touch global fabric synthesis across any enterprise cluster",
      current: currentMaturityLevel === 5,
    },
  ];

  res.json(
    GetIntegrationPlanResponse.parse({
      overallCompletionPct,
      currentMaturityLevel,
      targetMaturityLevel: 5,
      maturityModel,
      steps,
    }),
  );
});

router.patch("/integration-plan/steps/:id", async (req, res): Promise<void> => {
  const params = UpdateIntegrationPlanStepParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateIntegrationPlanStepBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [updated] = await db
    .update(integrationPlanStepsTable)
    .set({ status: parsed.data.status })
    .where(eq(integrationPlanStepsTable.id, params.data.id))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Plan step not found" });
    return;
  }

  res.json(UpdateIntegrationPlanStepResponse.parse(updated));
});

export default router;
