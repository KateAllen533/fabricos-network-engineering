import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bot,
  Check,
  Cpu,
  KeyRound,
  Plus,
  ShieldCheck,
  Star,
  Trash2,
  UserCheck,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { PageHeader, Panel, Bone, ErrorState, StatusTag, btn, field, lbl } from "@/components/kit";
import { cn } from "@/lib/utils";

interface UserProfile {
  id: number;
  displayName: string;
  email: string;
  roleTitle: string;
  organization: string;
  signingEnabled: boolean;
  signingKeyId: string;
  signatureLine: string;
  updatedAt: string;
}

interface CustomModel {
  id: number;
  name: string;
  provider: string;
  modelId: string;
  endpointUrl: string;
  hasApiKey: boolean;
  apiKeyMasked: string;
  temperature: number;
  maxTokens: number;
  isDefault: boolean;
  status: string;
}

interface CustomAgent {
  id: number;
  name: string;
  specialty: string;
  modelConfigId: number | null;
  endpointUrl: string;
  systemPrompt: string;
  autonomyLevel: number;
  enabled: boolean;
  signedBy: string;
}

interface ProfileResponse {
  profile: UserProfile;
  models: CustomModel[];
  agents: CustomAgent[];
}

const API = `${import.meta.env.BASE_URL}api/profile`;

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!res.ok) throw new Error(await res.text());
  if (res.status === 204) return undefined as T;
  return res.json();
}

const PROVIDERS = [
  { id: "openai", label: "OpenAI (BYO Key)" },
  { id: "anthropic", label: "Anthropic Claude (BYO Key)" },
  { id: "gemini", label: "Google Gemini (BYO Key)" },
  { id: "azure_openai", label: "Azure OpenAI Service" },
  { id: "custom_openai", label: "Custom OpenAI-Compatible / vLLM / Ollama" },
];

const SPECIALTIES = [
  { id: "design_studio", label: "AI Design Studio Architect" },
  { id: "config_synthesizer", label: "Config Synthesizer & Auditor" },
  { id: "discovery_mapper", label: "Autonomous Topology Mapper" },
  { id: "aiops_remediation", label: "AIOps Closed-Loop Healer" },
  { id: "custom_webhook", label: "External MCP / A2A Webhook Agent" },
];

export default function Profile() {
  const qc = useQueryClient();
  const { toast } = useToast();

  const q = useQuery<ProfileResponse>({
    queryKey: ["user-profile"],
    queryFn: () => apiJson<ProfileResponse>(API),
  });

  // Identity & Code Signing Form State
  const [form, setForm] = useState({
    displayName: "Kate Allen",
    email: "Globaltechnologyconsultingllc@gmail.com",
    roleTitle: "Principal Network Architect",
    organization: "Global Technology Consulting LLC",
    signingEnabled: true,
    signingKeyId: "FABOS-KA-ED25519-01",
    signatureLine: "Signed-off-by: Kate Allen <Globaltechnologyconsultingllc@gmail.com>",
  });

  useEffect(() => {
    if (q.data?.profile) {
      const p = q.data.profile;
      setForm({
        displayName: p.displayName,
        email: p.email,
        roleTitle: p.roleTitle,
        organization: p.organization,
        signingEnabled: p.signingEnabled,
        signingKeyId: p.signingKeyId,
        signatureLine: p.signatureLine,
      });
    }
  }, [q.data?.profile]);

  const saveProfile = useMutation({
    mutationFn: () => apiJson<UserProfile>(API, { method: "PATCH", body: JSON.stringify(form) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["user-profile"] });
      toast({ title: "Profile & Code Signing Updated", description: `All synthesized code is signed by ${form.displayName}` });
    },
  });

  // Add BYO Model Form
  const [showAddModel, setShowAddModel] = useState(false);
  const [newModel, setNewModel] = useState({
    name: "",
    provider: "openai",
    modelId: "gpt-5.2",
    endpointUrl: "https://api.openai.com/v1",
    apiKey: "",
    temperature: 0.2,
    maxTokens: 16384,
    isDefault: false,
  });

  const addModel = useMutation({
    mutationFn: () => apiJson<CustomModel>(`${API}/models`, { method: "POST", body: JSON.stringify(newModel) }),
    onSuccess: (m) => {
      qc.invalidateQueries({ queryKey: ["user-profile"] });
      setShowAddModel(false);
      setNewModel({ name: "", provider: "openai", modelId: "", endpointUrl: "", apiKey: "", temperature: 0.2, maxTokens: 16384, isDefault: false });
      toast({ title: `Added model ${m.name}` });
    },
  });

  const setDefaultModel = useMutation({
    mutationFn: (id: number) => apiJson(`${API}/models/${id}`, { method: "PATCH", body: JSON.stringify({ isDefault: true }) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["user-profile"] });
      toast({ title: "Updated active default model" });
    },
  });

  const deleteModel = useMutation({
    mutationFn: (id: number) => apiJson(`${API}/models/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["user-profile"] }),
  });

  // Add BYO Agent Form
  const [showAddAgent, setShowAddAgent] = useState(false);
  const [newAgent, setNewAgent] = useState({
    name: "",
    specialty: "design_studio",
    modelConfigId: null as number | null,
    endpointUrl: "",
    systemPrompt: "",
    autonomyLevel: 4,
    enabled: true,
  });

  const addAgent = useMutation({
    mutationFn: () =>
      apiJson<CustomAgent>(`${API}/agents`, {
        method: "POST",
        body: JSON.stringify({ ...newAgent, signedBy: form.displayName }),
      }),
    onSuccess: (a) => {
      qc.invalidateQueries({ queryKey: ["user-profile"] });
      setShowAddAgent(false);
      setNewAgent({ name: "", specialty: "design_studio", modelConfigId: null, endpointUrl: "", systemPrompt: "", autonomyLevel: 4, enabled: true });
      toast({ title: `Registered agent ${a.name}`, description: `Signed by ${a.signedBy}` });
    },
  });

  const toggleAgent = useMutation({
    mutationFn: ({ id, enabled }: { id: number; enabled: boolean }) =>
      apiJson(`${API}/agents/${id}`, { method: "PATCH", body: JSON.stringify({ enabled }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["user-profile"] }),
  });

  const deleteAgent = useMutation({
    mutationFn: (id: number) => apiJson(`${API}/agents/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["user-profile"] }),
  });

  const models = q.data?.models ?? [];
  const agents = q.data?.agents ?? [];

  return (
    <div>
      <PageHeader
        code="07 / PROFILE & BYO AI"
        title="Profile, Code Signing & BYO Models / Agents"
        sub="Manage your cryptographic code-signing identity and bring your own LLM providers, endpoints, and custom autonomous network agents."
      />

      {q.isLoading ? (
        <Bone className="h-96" />
      ) : q.isError ? (
        <ErrorState what="user profile" onRetry={() => q.refetch()} />
      ) : (
        <div className="space-y-6">
          {/* 1. Identity & Signed Code Attribution */}
          <div className="grid gap-4 xl:grid-cols-[1.2fr_1fr]">
            <Panel
              title="Architect identity & signed code policy"
              right={
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {form.signingEnabled ? "Code Signing Active" : "Signing Paused"}
                </span>
              }
            >
              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <label className={lbl}>Full Name (Code Signer)</label>
                  <input
                    data-testid="input-profile-name"
                    className={field}
                    value={form.displayName}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        displayName: e.target.value,
                        signatureLine: `Signed-off-by: ${e.target.value} <${form.email}>`,
                      })
                    }
                  />
                </div>
                <div>
                  <label className={lbl}>Email</label>
                  <input
                    data-testid="input-profile-email"
                    className={field}
                    value={form.email}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        email: e.target.value,
                        signatureLine: `Signed-off-by: ${form.displayName} <${e.target.value}>`,
                      })
                    }
                  />
                </div>
                <div>
                  <label className={lbl}>Role / Title</label>
                  <input
                    className={field}
                    value={form.roleTitle}
                    onChange={(e) => setForm({ ...form, roleTitle: e.target.value })}
                  />
                </div>
                <div>
                  <label className={lbl}>Organization</label>
                  <input
                    className={field}
                    value={form.organization}
                    onChange={(e) => setForm({ ...form, organization: e.target.value })}
                  />
                </div>
                <div>
                  <label className={lbl}>Signing Key ID</label>
                  <input
                    className={cn(field, "font-mono text-xs")}
                    value={form.signingKeyId}
                    onChange={(e) => setForm({ ...form, signingKeyId: e.target.value })}
                  />
                </div>
                <div className="flex items-end">
                  <label className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-border bg-secondary/50 px-3 py-2 text-xs font-medium text-foreground">
                    <span>Auto-sign all synthesized code & YAML</span>
                    <input
                      type="checkbox"
                      checked={form.signingEnabled}
                      onChange={(e) => setForm({ ...form, signingEnabled: e.target.checked })}
                      className="h-4 w-4 accent-primary"
                    />
                  </label>
                </div>
              </div>
              <div className="mt-4 flex justify-end">
                <button
                  data-testid="button-save-profile"
                  className={btn.primary}
                  disabled={saveProfile.isPending}
                  onClick={() => saveProfile.mutate()}
                >
                  <UserCheck className="h-4 w-4" />
                  {saveProfile.isPending ? "Saving..." : "Save Profile & Signing Key"}
                </button>
              </div>
            </Panel>

            {/* Live Signature Stamp Preview */}
            <Panel title="Live code signature stamp">
              <p className="text-xs text-muted-foreground">
                Every generated Junos Evolved, Azure Bicep, Arista EOS, NVIDIA UFM, and Kubernetes YAML manifest is automatically signed with this verified footer:
              </p>
              <pre
                data-testid="text-signature-preview"
                className="mt-3 overflow-auto rounded-lg border border-border bg-[hsl(224_24%_7%)] p-3.5 font-mono text-[11px] leading-relaxed text-emerald-400"
              >{`# =====================================================================
# ${form.signatureLine}
# Author: ${form.displayName} | Key-ID: ${form.signingKeyId}
# FabricOS-Signature: sha256:9f4c2e18b7a0d3c5
# =====================================================================`}</pre>
              <div className="mt-3 flex items-center gap-2 font-mono text-[10px] text-muted-foreground">
                <KeyRound className="h-3.5 w-3.5 text-primary" />
                Applies to AI Design Studio, Clusters & Intent Synthesizer, and K8s/Fabric Mapper
              </div>
            </Panel>
          </div>

          {/* 2. Bring Your Own Models (BYOM) */}
          <Panel
            title={`Bring Your Own Models (BYOM) · ${models.length}`}
            right={
              <button
                data-testid="button-open-add-model"
                className={btn.primary}
                onClick={() => setShowAddModel((v) => !v)}
              >
                <Plus className="h-3.5 w-3.5" />
                {showAddModel ? "Close" : "Add Model"}
              </button>
            }
          >
            {showAddModel && (
              <div className="mb-4 rounded-xl border border-primary/30 bg-primary/5 p-4">
                <div className="mb-3 font-mono text-[11px] font-semibold uppercase tracking-wider text-primary">
                  Configure Custom LLM Provider
                </div>
                <div className="grid gap-3 md:grid-cols-3">
                  <div>
                    <label className={lbl}>Display Name</label>
                    <input
                      data-testid="input-model-name"
                      className={field}
                      placeholder="My Private Claude / OpenAI"
                      value={newModel.name}
                      onChange={(e) => setNewModel({ ...newModel, name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={lbl}>Provider</label>
                    <select
                      className={field}
                      value={newModel.provider}
                      onChange={(e) => setNewModel({ ...newModel, provider: e.target.value })}
                    >
                      {PROVIDERS.map((p) => (
                        <option key={p.id} value={p.id}>{p.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={lbl}>Model ID</label>
                    <input
                      data-testid="input-model-id"
                      className={cn(field, "font-mono text-xs")}
                      placeholder="gpt-5.2 / claude-sonnet-4-6"
                      value={newModel.modelId}
                      onChange={(e) => setNewModel({ ...newModel, modelId: e.target.value })}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className={lbl}>Base Endpoint URL</label>
                    <input
                      className={cn(field, "font-mono text-xs")}
                      placeholder="https://api.openai.com/v1 or http://localhost:8000/v1"
                      value={newModel.endpointUrl}
                      onChange={(e) => setNewModel({ ...newModel, endpointUrl: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={lbl}>API Key (stored masked)</label>
                    <input
                      type="password"
                      className={cn(field, "font-mono text-xs")}
                      placeholder="sk-..."
                      value={newModel.apiKey}
                      onChange={(e) => setNewModel({ ...newModel, apiKey: e.target.value })}
                    />
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <label className="flex items-center gap-2 text-xs text-foreground">
                    <input
                      type="checkbox"
                      checked={newModel.isDefault}
                      onChange={(e) => setNewModel({ ...newModel, isDefault: e.target.checked })}
                      className="h-4 w-4 accent-primary"
                    />
                    Set as default model for all agents
                  </label>
                  <button
                    data-testid="button-save-model"
                    className={btn.primary}
                    disabled={addModel.isPending || !newModel.name || !newModel.modelId}
                    onClick={() => addModel.mutate()}
                  >
                    <Check className="h-3.5 w-3.5" />
                    Register Model
                  </button>
                </div>
              </div>
            )}

            <div className="grid gap-3 md:grid-cols-2">
              {models.map((m) => (
                <div
                  key={m.id}
                  data-testid={`card-model-${m.id}`}
                  className={cn(
                    "rounded-xl border p-3.5 transition",
                    m.isDefault ? "border-primary bg-primary/5" : "border-border bg-secondary/30",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <Cpu className="h-4 w-4 text-primary" />
                        <span className="font-display font-semibold text-foreground">{m.name}</span>
                        {m.isDefault && (
                          <span className="rounded bg-primary px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-primary-foreground">
                            Default
                          </span>
                        )}
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-muted-foreground">
                        {m.provider} · <span className="text-foreground">{m.modelId}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      {!m.isDefault && (
                        <button
                          title="Set as default"
                          className="rounded-md border border-border px-2 py-1 font-mono text-[10px] text-muted-foreground hover:border-primary hover:text-primary"
                          onClick={() => setDefaultModel.mutate(m.id)}
                        >
                          <Star className="inline h-3 w-3 mr-1" />Default
                        </button>
                      )}
                      <button
                        title="Remove model"
                        className="rounded-md p-1.5 text-muted-foreground hover:text-destructive"
                        onClick={() => deleteModel.mutate(m.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2 font-mono text-[10px] text-muted-foreground">
                    <span className="truncate max-w-[260px]">{m.endpointUrl || "Default Provider Endpoint"}</span>
                    <span>
                      Key: {m.hasApiKey ? <span className="text-emerald-500">{m.apiKeyMasked}</span> : "Workspace / Env"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </Panel>

          {/* 3. Bring Your Own Agents (BYOA) */}
          <Panel
            title={`Bring Your Own Agents (BYOA) · ${agents.length}`}
            right={
              <button
                data-testid="button-open-add-agent"
                className={btn.primary}
                onClick={() => setShowAddAgent((v) => !v)}
              >
                <Plus className="h-3.5 w-3.5" />
                {showAddAgent ? "Close" : "Add Custom Agent"}
              </button>
            }
          >
            {showAddAgent && (
              <div className="mb-4 rounded-xl border border-primary/30 bg-primary/5 p-4">
                <div className="mb-3 font-mono text-[11px] font-semibold uppercase tracking-wider text-primary">
                  Register Custom Autonomous Network Agent
                </div>
                <div className="grid gap-3 md:grid-cols-3">
                  <div>
                    <label className={lbl}>Agent Name</label>
                    <input
                      data-testid="input-agent-name"
                      className={field}
                      placeholder="Juniper Apstra Compliance Bot"
                      value={newAgent.name}
                      onChange={(e) => setNewAgent({ ...newAgent, name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={lbl}>Specialty</label>
                    <select
                      className={field}
                      value={newAgent.specialty}
                      onChange={(e) => setNewAgent({ ...newAgent, specialty: e.target.value })}
                    >
                      {SPECIALTIES.map((s) => (
                        <option key={s.id} value={s.id}>{s.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={lbl}>Bound BYO Model</label>
                    <select
                      className={field}
                      value={newAgent.modelConfigId ?? ""}
                      onChange={(e) =>
                        setNewAgent({ ...newAgent, modelConfigId: e.target.value ? Number(e.target.value) : null })
                      }
                    >
                      <option value="">Use Default Model</option>
                      {models.map((m) => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <label className={lbl}>External MCP / Webhook URL (optional)</label>
                    <input
                      className={cn(field, "font-mono text-xs")}
                      placeholder="https://agents.corp.internal/mcp/juniper-validator"
                      value={newAgent.endpointUrl}
                      onChange={(e) => setNewAgent({ ...newAgent, endpointUrl: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className={lbl}>Autonomy Level (L0–L5)</label>
                    <select
                      className={field}
                      value={newAgent.autonomyLevel}
                      onChange={(e) => setNewAgent({ ...newAgent, autonomyLevel: Number(e.target.value) })}
                    >
                      {[0, 1, 2, 3, 4, 5].map((l) => (
                        <option key={l} value={l}>Level L{l}</option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-3">
                    <label className={lbl}>System Prompt / Policy Instructions</label>
                    <textarea
                      rows={3}
                      className={field}
                      placeholder="Enforce 1:1 non-blocking rail symmetry, validate Juniper DLB & Azure ExpressRoute BGP timers..."
                      value={newAgent.systemPrompt}
                      onChange={(e) => setNewAgent({ ...newAgent, systemPrompt: e.target.value })}
                    />
                  </div>
                </div>
                <div className="mt-3 flex justify-end">
                  <button
                    data-testid="button-save-agent"
                    className={btn.primary}
                    disabled={addAgent.isPending || !newAgent.name}
                    onClick={() => addAgent.mutate()}
                  >
                    <Check className="h-3.5 w-3.5" />
                    Register Agent (Signed by {form.displayName})
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              {agents.map((a) => {
                const boundModel = models.find((m) => m.id === a.modelConfigId);
                return (
                  <div
                    key={a.id}
                    data-testid={`card-agent-${a.id}`}
                    className="flex flex-col gap-3 rounded-xl border border-border bg-secondary/30 p-3.5 md:flex-row md:items-start md:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Bot className="h-4 w-4 text-primary" />
                        <span className="font-display font-semibold text-foreground">{a.name}</span>
                        <StatusTag status={a.enabled ? "active" : "disconnected"} />
                        <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-primary">
                          L{a.autonomyLevel}
                        </span>
                        <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
                          Signed: {a.signedBy}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-muted-foreground">{a.systemPrompt || "Custom autonomous agent"}</p>
                      <div className="mt-2 flex flex-wrap gap-3 font-mono text-[10px] text-muted-foreground">
                        <span>Specialty: {a.specialty.replace("_", " ")}</span>
                        <span>Model: {boundModel ? boundModel.name : "Default Model"}</span>
                        {a.endpointUrl && <span>Endpoint: {a.endpointUrl}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        className="rounded-md border border-border px-2.5 py-1 font-mono text-[10px] uppercase text-foreground hover:border-primary"
                        onClick={() => toggleAgent.mutate({ id: a.id, enabled: !a.enabled })}
                      >
                        {a.enabled ? "Pause" : "Enable"}
                      </button>
                      <button
                        className="rounded-md p-1.5 text-muted-foreground hover:text-destructive"
                        onClick={() => deleteAgent.mutate(a.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
