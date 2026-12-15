import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plug, Plus, RefreshCw, Check } from "lucide-react";
import {
  useGetIntegrationPlan, getGetIntegrationPlanQueryKey, useUpdateIntegrationPlanStep, useListEnterpriseIntegrations, getListEnterpriseIntegrationsQueryKey,
  useCreateEnterpriseIntegration, useUpdateEnterpriseIntegration, useTestEnterpriseIntegration, getGetDashboardSummaryQueryKey,
} from "@workspace/api-client-react";
import type { EnterpriseIntegration, IntegrationPlanStep, IntegrationStepUpdateStatus, IntegrationTestResult } from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { PageHeader, Panel, Bone, ErrorState, EmptyState, StatusTag, btn, field, lbl, ago } from "@/components/kit";
import { cn } from "@/lib/utils";

const NEXT: Record<string, IntegrationStepUpdateStatus> = { not_started: "in_progress", in_progress: "completed", completed: "not_started" };

export default function EnterprisePlan() {
  const qc = useQueryClient();
  const plan = useGetIntegrationPlan();
  const ints = useListEnterpriseIntegrations();
  const [add, setAdd] = useState(false);
  const upd = useUpdateIntegrationPlanStep({ mutation: { onSuccess: () => { qc.invalidateQueries({ queryKey: getGetIntegrationPlanQueryKey() }); qc.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() }); } } });

  const phases = new Map<number, { title: string; steps: IntegrationPlanStep[] }>();
  (plan.data?.steps ?? []).forEach((s) => { if (!phases.has(s.phaseNumber)) phases.set(s.phaseNumber, { title: s.phaseTitle, steps: [] }); phases.get(s.phaseNumber)!.steps.push(s); });

  return (
    <div>
      <PageHeader code="06 / BLUEPRINT" title="Enterprise Integration Plan" sub="Five phases from read-only discovery to closed-loop autonomy, and the connectors that carry the map into the rest of the enterprise." />
      {plan.isLoading ? <Bone className="h-72" /> : plan.isError || !plan.data ? <ErrorState what="integration plan" onRetry={() => plan.refetch()} /> : (
        <>
          <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
            <div className="rounded-md bg-sidebar p-5 text-sidebar-foreground">
              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[hsl(46_96%_54%)]">Rollout</div>
              <div className="font-display text-5xl font-bold text-foreground tnum" data-testid="text-plan-completion">{plan.data.overallCompletionPct.toFixed(1)}%</div>
              <div className="mt-3 h-1.5 rounded-full bg-sidebar-accent"><div className="h-full rounded-full bg-[hsl(46_96%_54%)] transition-all duration-700" style={{ width: `${plan.data.overallCompletionPct}%` }} /></div>
              <div className="mt-4 flex justify-between font-mono text-xs"><span>Current L{plan.data.currentMaturityLevel}</span><span className="text-[hsl(184_60%_60%)]">Target L{plan.data.targetMaturityLevel}</span></div>
            </div>
            <Panel title="L0-L5 autonomy maturity model" bodyClass="p-0">
              <div className="grid divide-y divide-border md:grid-cols-6 md:divide-x md:divide-y-0">
                {plan.data.maturityModel.map((m) => (
                  <div key={m.level} data-testid={`maturity-${m.level}`} className={cn("p-3", m.current && "bg-[hsl(46_96%_54%)]/15", m.level > plan.data!.currentMaturityLevel && m.level <= plan.data!.targetMaturityLevel && "bg-accent/5")}>
                    <div className="flex items-center justify-between"><span className="font-display text-xl font-bold">L{m.level}</span>{m.current && <span className="rounded-sm bg-primary px-1 font-mono text-[9px] text-primary-foreground">NOW</span>}{m.level === plan.data!.targetMaturityLevel && !m.current && <span className="rounded-sm bg-accent px-1 font-mono text-[9px] text-accent-foreground">TARGET</span>}</div>
                    <div className="text-sm font-semibold">{m.name}</div>
                    <p className="mt-1 text-xs text-muted-foreground">{m.description}</p>
                    <p className="mt-2 border-t border-border pt-1 font-mono text-[10px] text-accent">{m.mappingCapability}</p>
                  </div>
                ))}
              </div>
            </Panel>
          </div>

          <div className="mt-4 space-y-3">
            {Array.from(phases.entries()).sort((a, b) => a[0] - b[0]).map(([n, p]) => {
              const done = p.steps.filter((s) => s.status === "completed").length;
              return (
                <Panel key={n} title={<span>Phase {n} · {p.title}</span>} right={<span className="font-mono text-[10px] text-muted-foreground">{done}/{p.steps.length}</span>} bodyClass="p-0">
                  <ul className="divide-y divide-border">
                    {p.steps.map((s) => (
                      <li key={s.id} className="grid gap-2 px-4 py-3 md:grid-cols-[28px_1fr_200px_140px] md:items-center" data-testid={`row-step-${s.id}`}>
                        <button data-testid={`button-step-cycle-${s.id}`} title="Advance status" disabled={upd.isPending} onClick={() => upd.mutate({ id: s.id, data: { status: NEXT[s.status] ?? "in_progress" } })}
                          className={cn("flex h-6 w-6 items-center justify-center rounded-sm border transition active:scale-90", s.status === "completed" ? "border-emerald-600 bg-emerald-600 text-white" : s.status === "in_progress" ? "border-accent bg-accent/15" : "border-border")}>
                          {s.status === "completed" ? <Check className="h-3.5 w-3.5" /> : s.status === "in_progress" ? <span className="h-2 w-2 rounded-full bg-accent pulse-dot" /> : null}
                        </button>
                        <div><div className={cn("font-medium", s.status === "completed" && "text-muted-foreground line-through decoration-1")}>{s.title}</div><div className="text-xs text-muted-foreground">{s.description}</div><div className="mt-1 flex flex-wrap gap-1">{s.targetSystems.map((t) => <span key={t} className="rounded-sm bg-secondary px-1.5 font-mono text-[10px]">{t}</span>)}</div></div>
                        <div className="text-xs"><div className="font-mono text-[10px] uppercase text-muted-foreground">{s.ownerTeam}</div>{s.deliverable}</div>
                        <select data-testid={`select-step-status-${s.id}`} className={cn(field, "py-1 text-xs")} value={s.status} onChange={(e) => upd.mutate({ id: s.id, data: { status: e.target.value as IntegrationStepUpdateStatus } })}>
                          <option value="not_started">not started</option><option value="in_progress">in progress</option><option value="completed">completed</option>
                        </select>
                      </li>
                    ))}
                  </ul>
                </Panel>
              );
            })}
          </div>
        </>
      )}

      <div className="mt-8 mb-3 flex items-center justify-between">
        <h2 className="font-display text-xl font-semibold">Enterprise connectors</h2>
        <button data-testid="button-add-connector" className={btn.amber} onClick={() => setAdd(true)}><Plus className="h-4 w-4" />Add connector</button>
      </div>
      {ints.isLoading ? <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2, 3, 4, 5].map((i) => <Bone key={i} className="h-44" />)}</div> : ints.isError ? <ErrorState what="connectors" onRetry={() => ints.refetch()} /> : !ints.data?.length ? (
        <EmptyState icon={<Plug className="h-5 w-5" />} title="No connectors" body="Wire FabricOS to Visio, NetBox, UFM and friends." />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{ints.data.map((i) => <Connector key={i.id} it={i} />)}</div>
      )}
      <AddConnector open={add} onOpenChange={setAdd} />
    </div>
  );
}

function Connector({ it }: { it: EnterpriseIntegration }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [result, setResult] = useState<IntegrationTestResult | null>(null);
  const inv = () => { qc.invalidateQueries({ queryKey: getListEnterpriseIntegrationsQueryKey() }); qc.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() }); };
  const test = useTestEnterpriseIntegration({ mutation: { onSuccess: (r) => { setResult(r); inv(); toast({ title: r.reachable ? `${it.name} reachable` : `${it.name} unreachable`, description: r.message, variant: r.reachable ? "default" : "destructive" }); } } });
  const upd = useUpdateEnterpriseIntegration({ mutation: { onSuccess: inv } });
  const connected = it.status === "connected" || it.status === "active";
  return (
    <div data-testid={`card-connector-${it.id}`} className="flex flex-col glass rounded-xl p-4">
      <div className="flex items-start justify-between gap-2">
        <div><div className="font-display text-base font-semibold">{it.name}</div><div className="font-mono text-[10px] uppercase text-muted-foreground">{it.vendor} · {it.category} · {it.protocol}</div></div>
        <StatusTag status={it.status} />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{it.description}</p>
      <div className="mt-2 flex flex-wrap gap-1">{it.capabilities.map((c) => <span key={c} className="rounded-sm bg-secondary px-1.5 font-mono text-[10px]">{c}</span>)}</div>
      <div className="mt-2 truncate font-mono text-[10px] text-muted-foreground">{it.endpointUrl}</div>
      {result && <div className={cn("mt-2 rounded-sm px-2 py-1 font-mono text-[10px] rise", result.reachable ? "bg-emerald-600/10 text-emerald-700" : "bg-destructive/10 text-destructive")}>{result.latencyMs} ms · {result.syncedEntities} entities synced</div>}
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
        <button data-testid={`button-test-${it.id}`} className={btn.ghost} disabled={test.isPending} onClick={() => test.mutate({ id: it.id })}><RefreshCw className={cn("h-3.5 w-3.5", test.isPending && "animate-spin")} />{test.isPending ? "Testing" : "Test"}</button>
        <button data-testid={`button-toggle-${it.id}`} className={connected ? btn.danger : btn.aqua} disabled={upd.isPending} onClick={() => upd.mutate({ id: it.id, data: { status: connected ? "disconnected" : "connected" } })}>{connected ? "Disconnect" : "Connect"}</button>
        <select data-testid={`select-sync-${it.id}`} className="ml-auto rounded-sm border border-border bg-background px-1.5 py-1 font-mono text-[10px]" value={it.syncMode} onChange={(e) => upd.mutate({ id: it.id, data: { syncMode: e.target.value } })}>
          {Array.from(new Set([it.syncMode, "realtime", "scheduled", "on_demand", "bidirectional"])).map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>
      <div className="mt-1 font-mono text-[9px] text-muted-foreground">last sync {ago(it.lastSyncAt)}</div>
    </div>
  );
}

function AddConnector({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const init = { name: "", category: "diagramming", vendor: "", protocol: "REST", endpointUrl: "https://", syncMode: "scheduled", description: "", capabilities: "" };
  const [f, setF] = useState(init);
  const m = useCreateEnterpriseIntegration({ mutation: { onSuccess: (i) => { qc.invalidateQueries({ queryKey: getListEnterpriseIntegrationsQueryKey() }); qc.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() }); onOpenChange(false); setF(init); toast({ title: `${i.name} registered` }); } } });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle className="font-display">Register enterprise connector</DialogTitle></DialogHeader>
        <form className="grid grid-cols-2 gap-3" onSubmit={(e) => { e.preventDefault(); m.mutate({ data: { ...f, capabilities: f.capabilities.split(",").map((s) => s.trim()).filter(Boolean) } }); }}>
          <div><label className={lbl}>Name</label><input required data-testid="input-connector-name" className={field} value={f.name} onChange={set("name")} placeholder="NetBox DCIM" /></div>
          <div><label className={lbl}>Vendor</label><input required className={field} value={f.vendor} onChange={set("vendor")} /></div>
          <div><label className={lbl}>Category</label><select className={field} value={f.category} onChange={set("category")}>{["diagramming", "dcim", "fabric_manager", "orchestration", "itsm", "scheduler"].map((x) => <option key={x}>{x}</option>)}</select></div>
          <div><label className={lbl}>Protocol</label><select className={field} value={f.protocol} onChange={set("protocol")}>{["REST", "gRPC", "gNMI", "NETCONF", "GraphQL", "Webhook"].map((x) => <option key={x}>{x}</option>)}</select></div>
          <div className="col-span-2"><label className={lbl}>Endpoint URL</label><input required className={field} value={f.endpointUrl} onChange={set("endpointUrl")} /></div>
          <div><label className={lbl}>Sync mode</label><select className={field} value={f.syncMode} onChange={set("syncMode")}>{["realtime", "scheduled", "on_demand", "bidirectional"].map((x) => <option key={x}>{x}</option>)}</select></div>
          <div><label className={lbl}>Capabilities (comma)</label><input className={field} value={f.capabilities} onChange={set("capabilities")} placeholder="rack sync, cable import" /></div>
          <div className="col-span-2"><label className={lbl}>Description</label><textarea required rows={2} className={field} value={f.description} onChange={set("description")} /></div>
          <button data-testid="button-submit-connector" className={cn(btn.primary, "col-span-2")} disabled={m.isPending}>{m.isPending ? "Registering..." : "Register"}</button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
