import { Router, type IRouter } from "express";
import { eq, asc } from "drizzle-orm";
import {
  db,
  userProfilesTable,
  customModelsTable,
  customAgentsTable,
  type CustomModelRow,
} from "@workspace/db";
import { getActiveUserProfile } from "../lib/code-signer";

const router: IRouter = Router();

function maskKey(k: string): string {
  if (!k) return "";
  if (k.length <= 8) return "••••••••";
  return `${k.slice(0, 4)}••••••${k.slice(-4)}`;
}

function serializeModel(m: CustomModelRow) {
  return {
    id: m.id,
    name: m.name,
    provider: m.provider,
    modelId: m.modelId,
    endpointUrl: m.endpointUrl,
    hasApiKey: Boolean(m.apiKey && m.apiKey.length > 0),
    apiKeyMasked: maskKey(m.apiKey),
    temperature: m.temperature,
    maxTokens: m.maxTokens,
    isDefault: m.isDefault,
    status: m.status,
    createdAt: m.createdAt.toISOString(),
  };
}

async function ensureDefaultModelsAndAgents() {
  const profile = await getActiveUserProfile();
  const existingModels = await db.select().from(customModelsTable).orderBy(asc(customModelsTable.id));

  let models = existingModels;
  if (models.length === 0) {
    models = await db
      .insert(customModelsTable)
      .values([
        {
          name: "OpenAI GPT-5.2 (BYO)",
          provider: "openai",
          modelId: "gpt-5.2",
          endpointUrl: "https://api.openai.com/v1",
          apiKey: "",
          temperature: 0.15,
          maxTokens: 16384,
          isDefault: true,
          status: "active",
        },
        {
          name: "Anthropic Claude Sonnet 4.6 (BYO)",
          provider: "anthropic",
          modelId: "claude-sonnet-4-6",
          endpointUrl: "https://api.anthropic.com/v1",
          apiKey: "",
          temperature: 0.2,
          maxTokens: 16384,
          isDefault: false,
          status: "configured",
        },
        {
          name: "Azure OpenAI Enterprise GPT-5",
          provider: "azure_openai",
          modelId: "gpt-5-eastus2",
          endpointUrl: "https://ai-fabric-eastus2.openai.azure.com/openai/deployments/gpt-5",
          apiKey: "",
          temperature: 0.1,
          maxTokens: 16384,
          isDefault: false,
          status: "configured",
        },
        {
          name: "Local vLLM / Private Cluster Model",
          provider: "custom_openai",
          modelId: "meta-llama/Llama-3.3-70B-Instruct",
          endpointUrl: "http://vllm-internal.corp.local:8000/v1",
          apiKey: "",
          temperature: 0.2,
          maxTokens: 8192,
          isDefault: false,
          status: "configured",
        },
      ])
      .returning();
  }

  const existingAgents = await db.select().from(customAgentsTable).orderBy(asc(customAgentsTable.id));
  let agents = existingAgents;
  if (agents.length === 0) {
    agents = await db
      .insert(customAgentsTable)
      .values([
        {
          name: "Kate's Juniper & Azure Fabric Architect",
          specialty: "design_studio",
          modelConfigId: models[0]?.id ?? null,
          endpointUrl: "",
          systemPrompt:
            "Synthesize 1:1 non-blocking AI fabrics for Juniper QFX5240/PTX10008 and Microsoft Azure Managed Network Fabric with strict PFC/ECN and BGP-EVPN validation.",
          autonomyLevel: 4,
          enabled: true,
          signedBy: profile.displayName,
        },
        {
          name: "Lossless RoCEv2 & InfiniBand Auditor",
          specialty: "config_synthesizer",
          modelConfigId: models[1]?.id ?? null,
          endpointUrl: "",
          systemPrompt:
            "Verify zero-drop Priority 3 PFC, ECN thresholds, SHARP v3 collectives, and sign every approved config with Kate Allen's cryptographic header.",
          autonomyLevel: 4,
          enabled: true,
          signedBy: profile.displayName,
        },
      ])
      .returning();
  }

  return { profile, models, agents };
}

router.get("/profile", async (_req, res) => {
  const { profile, models, agents } = await ensureDefaultModelsAndAgents();
  res.json({
    profile: {
      ...profile,
      updatedAt: profile.updatedAt.toISOString(),
    },
    models: models.map(serializeModel),
    agents: agents.map((a) => ({
      ...a,
      createdAt: a.createdAt.toISOString(),
    })),
  });
});

router.patch("/profile", async (req, res) => {
  const b = (req.body ?? {}) as Record<string, unknown>;
  const current = await getActiveUserProfile();
  const displayName = typeof b.displayName === "string" && b.displayName.trim() ? b.displayName.trim() : current.displayName;
  const email = typeof b.email === "string" && b.email.trim() ? b.email.trim() : current.email;
  const roleTitle = typeof b.roleTitle === "string" && b.roleTitle.trim() ? b.roleTitle.trim() : current.roleTitle;
  const organization = typeof b.organization === "string" && b.organization.trim() ? b.organization.trim() : current.organization;
  const signingEnabled = typeof b.signingEnabled === "boolean" ? b.signingEnabled : current.signingEnabled;
  const signingKeyId = typeof b.signingKeyId === "string" && b.signingKeyId.trim() ? b.signingKeyId.trim() : current.signingKeyId;
  const signatureLine =
    typeof b.signatureLine === "string" && b.signatureLine.trim()
      ? b.signatureLine.trim()
      : `Signed-off-by: ${displayName} <${email}>`;

  const [updated] = await db
    .update(userProfilesTable)
    .set({
      displayName,
      email,
      roleTitle,
      organization,
      signingEnabled,
      signingKeyId,
      signatureLine,
      updatedAt: new Date(),
    })
    .where(eq(userProfilesTable.id, current.id))
    .returning();

  res.json({ ...updated, updatedAt: updated.updatedAt.toISOString() });
});

router.post("/profile/models", async (req, res) => {
  const b = (req.body ?? {}) as Record<string, unknown>;
  const name = String(b.name ?? "").trim();
  const provider = String(b.provider ?? "openai").trim();
  const modelId = String(b.modelId ?? "").trim();
  if (!name || !modelId) {
    res.status(400).json({ error: "Model name and modelId are required" });
    return;
  }
  const endpointUrl = String(b.endpointUrl ?? "").trim();
  const apiKey = String(b.apiKey ?? "").trim();
  const temperature = typeof b.temperature === "number" ? b.temperature : 0.2;
  const maxTokens = typeof b.maxTokens === "number" ? Math.round(b.maxTokens) : 8192;
  const isDefault = Boolean(b.isDefault);

  if (isDefault) {
    await db.update(customModelsTable).set({ isDefault: false });
  }
  const [created] = await db
    .insert(customModelsTable)
    .values({
      name,
      provider,
      modelId,
      endpointUrl,
      apiKey,
      temperature,
      maxTokens,
      isDefault,
      status: apiKey || endpointUrl ? "active" : "configured",
    })
    .returning();
  res.status(201).json(serializeModel(created));
});

router.patch("/profile/models/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) {
    res.status(400).json({ error: "Invalid model id" });
    return;
  }
  const b = (req.body ?? {}) as Record<string, unknown>;
  if (b.isDefault === true) {
    await db.update(customModelsTable).set({ isDefault: false });
  }
  const updateData: Record<string, unknown> = {};
  if (typeof b.name === "string" && b.name.trim()) updateData.name = b.name.trim();
  if (typeof b.provider === "string") updateData.provider = b.provider;
  if (typeof b.modelId === "string" && b.modelId.trim()) updateData.modelId = b.modelId.trim();
  if (typeof b.endpointUrl === "string") updateData.endpointUrl = b.endpointUrl.trim();
  if (typeof b.apiKey === "string" && b.apiKey.trim()) updateData.apiKey = b.apiKey.trim();
  if (typeof b.temperature === "number") updateData.temperature = b.temperature;
  if (typeof b.maxTokens === "number") updateData.maxTokens = Math.round(b.maxTokens);
  if (typeof b.isDefault === "boolean") updateData.isDefault = b.isDefault;
  if (typeof b.status === "string") updateData.status = b.status;

  const [updated] = await db
    .update(customModelsTable)
    .set(updateData)
    .where(eq(customModelsTable.id, id))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Model not found" });
    return;
  }
  res.json(serializeModel(updated));
});

router.delete("/profile/models/:id", async (req, res) => {
  const id = Number(req.params.id);
  await db.delete(customModelsTable).where(eq(customModelsTable.id, id));
  res.status(204).end();
});

router.post("/profile/agents", async (req, res) => {
  const b = (req.body ?? {}) as Record<string, unknown>;
  const name = String(b.name ?? "").trim();
  if (!name) {
    res.status(400).json({ error: "Agent name is required" });
    return;
  }
  const profile = await getActiveUserProfile();
  const [created] = await db
    .insert(customAgentsTable)
    .values({
      name,
      specialty: String(b.specialty ?? "design_studio"),
      modelConfigId: typeof b.modelConfigId === "number" ? b.modelConfigId : null,
      endpointUrl: String(b.endpointUrl ?? "").trim(),
      systemPrompt: String(b.systemPrompt ?? "").trim(),
      autonomyLevel: typeof b.autonomyLevel === "number" ? Math.max(0, Math.min(5, Math.round(b.autonomyLevel))) : 4,
      enabled: typeof b.enabled === "boolean" ? b.enabled : true,
      signedBy: typeof b.signedBy === "string" && b.signedBy.trim() ? b.signedBy.trim() : profile.displayName,
    })
    .returning();
  res.status(201).json({ ...created, createdAt: created.createdAt.toISOString() });
});

router.patch("/profile/agents/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) {
    res.status(400).json({ error: "Invalid agent id" });
    return;
  }
  const b = (req.body ?? {}) as Record<string, unknown>;
  const updateData: Record<string, unknown> = {};
  if (typeof b.name === "string" && b.name.trim()) updateData.name = b.name.trim();
  if (typeof b.specialty === "string") updateData.specialty = b.specialty;
  if (b.modelConfigId === null || typeof b.modelConfigId === "number") updateData.modelConfigId = b.modelConfigId;
  if (typeof b.endpointUrl === "string") updateData.endpointUrl = b.endpointUrl.trim();
  if (typeof b.systemPrompt === "string") updateData.systemPrompt = b.systemPrompt.trim();
  if (typeof b.autonomyLevel === "number") updateData.autonomyLevel = Math.max(0, Math.min(5, Math.round(b.autonomyLevel)));
  if (typeof b.enabled === "boolean") updateData.enabled = b.enabled;
  if (typeof b.signedBy === "string" && b.signedBy.trim()) updateData.signedBy = b.signedBy.trim();

  const [updated] = await db
    .update(customAgentsTable)
    .set(updateData)
    .where(eq(customAgentsTable.id, id))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Agent not found" });
    return;
  }
  res.json({ ...updated, createdAt: updated.createdAt.toISOString() });
});

router.delete("/profile/agents/:id", async (req, res) => {
  const id = Number(req.params.id);
  await db.delete(customAgentsTable).where(eq(customAgentsTable.id, id));
  res.status(204).end();
});

export default router;
