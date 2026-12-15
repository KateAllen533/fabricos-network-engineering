import { useMemo, useState } from "react";
import { Check, Copy, Database, Download, Layers, PlusCircle, Server } from "lucide-react";
import { useCreateTopologyNode, useCreateTopologyLink } from "@workspace/api-client-react";
import type { TopologyNode } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { btn, field, lbl } from "@/components/kit";
import { cn } from "@/lib/utils";

interface FabricK8sMapperProps {
  clusterId?: number;
  clusterName?: string;
  fabricType?: string;
  existingNodes?: TopologyNode[];
  onNodesInjected?: () => void;
}

export function FabricK8sMapper({
  clusterId,
  clusterName = "ai-fabric-cluster",
  fabricType = "InfiniBand XDR 800G",
  existingNodes = [],
  onNodesInjected,
}: FabricK8sMapperProps) {
  const { toast } = useToast();
  const [cni, setCni] = useState("nvidia-netop-multus");
  const [namespace, setNamespace] = useState("ai-training-prod");
  const [vni, setVni] = useState("10400");
  const [rails, setRails] = useState("8");
  const [qosMode, setQosMode] = useState(
    fabricType.toLowerCase().includes("infiniband") ? "ib-sharp-ar" : "rocev2-pfc-ecn",
  );
  const [storageBackend, setStorageBackend] = useState("postgres-vector-nvmeof");
  const [copied, setCopied] = useState(false);
  const [injecting, setInjecting] = useState(false);

  const createNode = useCreateTopologyNode();
  const createLink = useCreateTopologyLink();

  const yamlManifest = useMemo(() => {
    const slug = clusterName.toLowerCase().replace(/[^a-z0-9-]+/g, "-");
    const isIb = qosMode === "ib-sharp-ar";
    const cniLabel =
      cni === "nvidia-netop-multus"
        ? "NVIDIA Network Operator + Multus SR-IOV RDMA"
        : cni === "cilium-bgp"
          ? "Cilium eBPF + BGP Control Plane"
          : "Calico VXLAN + RDMA Device Plugin";

    return `# =====================================================================
# FabricOS — Fabric & Kubernetes Container Configuration Mapping
# Cluster: ${clusterName} | Fabric: ${fabricType}
# CNI Stack: ${cniLabel}
# =====================================================================
apiVersion: mellanox.com/v1alpha1
kind: NicClusterPolicy
metadata:
  name: ${slug}-fabric-policy
  namespace: ${namespace}
spec:
  ofedDriver:
    image: doca-driver
    version: "24.10-0.7.0"
  rdmaSharedDevicePlugin:
    config: |
      {
        "configList": [{
          "resourceName": "${isIb ? "rdma_ib_rail" : "rdma_roce_gdr"}",
          "rdmaHcaMax": ${rails},
          "selectors": {
            "vendors": ["15b3"],
            "linkTypes": ["${isIb ? "infiniband" : "ethernet"}"]
          }
        }]
      }
---
apiVersion: sriovnetwork.openshift.io/v1
kind: SriovNetwork
metadata:
  name: ${slug}-rail-network
  namespace: ${namespace}
spec:
  resourceName: ${isIb ? "rdma_ib_rail" : "rdma_roce_gdr"}
  networkNamespace: ${namespace}
  vlan: ${Number(vni) % 4094}
  ipam: |
    {
      "type": "whereabouts",
      "range": "10.250.${Number(vni) % 200}.0/22"
    }
---
apiVersion: cilium.io/v2alpha1
kind: CiliumBGPClusterConfig
metadata:
  name: ${slug}-evpn-mapping
spec:
  bgpInstances:
    - name: "fabric-underlay"
      localASN: 65200
      peers:
        - name: "leaf-tor-evpn"
          peerASN: 65100
          peerAddress: "10.250.0.1"
          evpnVni: ${vni}
          qosProfile: "${isIb ? "SHARP-v3-Adaptive-Routing" : "RoCEv2-PFC-Prio3-ECN-120KB"}"
---
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: ${storageBackend}
provisioner: csi.fabricos.io/nvme-of-rdma
parameters:
  transport: "${isIb ? "infiniband-rdma" : "rocev2-nvme-tcp"}"
  databaseEngine: "${storageBackend === "postgres-vector-nvmeof" ? "PostgreSQL-pgvector-HA" : "Checkpoint-NVMe-Tier0"}"
  fabricVni: "${vni}"
---
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: ${slug}-distributed-trainer
  namespace: ${namespace}
spec:
  replicas: ${rails}
  template:
    metadata:
      annotations:
        k8s.v1.cni.cncf.io/networks: "${namespace}/${slug}-rail-network"
        fabricos.io/rail-affinity: "1-to-1-non-blocking"
        fabricos.io/db-endpoint: "${slug}-ckpt-vectordb.${namespace}.svc"
    spec:
      containers:
        - name: trainer
          image: nvcr.io/nvidia/pytorch:24.10-py3
          resources:
            limits:
              nvidia.com/gpu: "8"
              rdma/${isIb ? "rdma_ib_rail" : "rdma_roce_gdr"}: "${rails}"
# =====================================================================
# Signed-off-by: Kate Allen <Globaltechnologyconsultingllc@gmail.com>
# Author: Kate Allen | Key-ID: FABOS-KA-ED25519-01
# =====================================================================`;
  }, [clusterName, fabricType, cni, namespace, vni, rails, qosMode, storageBackend]);

  const downloadYaml = () => {
    const slug = clusterName.toLowerCase().replace(/[^a-z0-9-]+/g, "-");
    const url = URL.createObjectURL(new Blob([yamlManifest], { type: "text/yaml" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug}-fabric-k8s-mapping.yaml`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast({ title: "Downloaded Kubernetes & Fabric YAML", description: `${slug}-fabric-k8s-mapping.yaml` });
  };

  const injectK8sAndDbNodes = async () => {
    if (!clusterId) return;
    setInjecting(true);
    try {
      const slug = clusterName.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 10);
      const maxY = existingNodes.length ? Math.max(...existingNodes.map((n) => n.posY)) : 440;
      const k8sNode = await createNode.mutateAsync({
        id: clusterId,
        data: {
          hostname: `${slug}-k8s-${namespace.slice(0, 8)}`,
          role: "kubernetes",
          vendor: cni === "cilium-bgp" ? "Cilium / K8s" : "Kubernetes / Multus",
          model: `K8s 1.32 · ${rails}-Rail SR-IOV`,
          layer: "kubernetes",
          mgmtIp: `10.250.20.${10 + existingNodes.length}`,
          asn: 65200,
          portCapacity: `${rails}x400G RDMA VF`,
          posX: 240,
          posY: maxY + 165,
          discoveredVia: "Fabric & K8s Mapper",
        },
      });

      const dbNode = await createNode.mutateAsync({
        id: clusterId,
        data: {
          hostname: `${slug}-db-vector-01`,
          role: "database",
          vendor: "PostgreSQL / NVMe-oF",
          model: storageBackend === "postgres-vector-nvmeof" ? "Vector & Metadata DB" : "Checkpoint Storage DB",
          layer: "management",
          mgmtIp: `10.250.30.${10 + existingNodes.length}`,
          asn: null,
          portCapacity: "4x400G NVMe-oF",
          posX: 580,
          posY: maxY + 165,
          discoveredVia: "Fabric & K8s Mapper",
        },
      });

      const podAnchor =
        existingNodes.find((n) => n.role === "gpu_superpod" || n.role === "tpu_pod") ??
        existingNodes[existingNodes.length - 1];
      const borderAnchor =
        existingNodes.find((n) => n.role === "border_gateway" || n.role === "leaf") ?? podAnchor;

      if (podAnchor) {
        await createLink.mutateAsync({
          id: clusterId,
          data: {
            sourceNodeId: podAnchor.id,
            targetNodeId: k8sNode.id,
            sourcePort: "sriov-vf0",
            targetPort: "multus-rdma0",
            protocol: "K8s Multus SR-IOV RDMA",
            speedGbps: 400,
            latencyUs: 0.44,
            layer: "kubernetes",
          },
        });
      }
      if (borderAnchor) {
        await createLink.mutateAsync({
          id: clusterId,
          data: {
            sourceNodeId: borderAnchor.id,
            targetNodeId: dbNode.id,
            sourcePort: "Et1/24",
            targetPort: "nvme-rdma0",
            protocol: "NVMe-oF RDMA",
            speedGbps: 400,
            latencyUs: 0.92,
            layer: "management",
          },
        });
      }
      await createLink.mutateAsync({
        id: clusterId,
        data: {
          sourceNodeId: k8sNode.id,
          targetNodeId: dbNode.id,
          sourcePort: "csi-pvc0",
          targetPort: "pg-5432",
          protocol: "K8s CSI / Postgres",
          speedGbps: 200,
          latencyUs: 1.05,
          layer: "kubernetes",
        },
      });

      onNodesInjected?.();
      toast({
        title: "Mapped Kubernetes & Database nodes",
        description: "Added K8s container mesh, Database cylinder, and RDMA/CSI links to live topology.",
      });
    } catch {
      toast({ title: "Could not map nodes", variant: "destructive" });
    } finally {
      setInjecting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={lbl}>Kubernetes CNI Stack</label>
          <select data-testid="select-k8s-cni" className={cn(field, "text-xs")} value={cni} onChange={(e) => setCni(e.target.value)}>
            <option value="nvidia-netop-multus">NVIDIA Network Operator + Multus</option>
            <option value="cilium-bgp">Cilium eBPF + BGP Control Plane</option>
            <option value="calico-rdma">Calico VXLAN + RDMA Plugin</option>
          </select>
        </div>
        <div>
          <label className={lbl}>Fabric QoS Profile</label>
          <select data-testid="select-fabric-qos" className={cn(field, "text-xs")} value={qosMode} onChange={(e) => setQosMode(e.target.value)}>
            <option value="ib-sharp-ar">InfiniBand SHARP v3 + Adaptive Routing</option>
            <option value="rocev2-pfc-ecn">RoCEv2 Priority 3 PFC + ECN</option>
          </select>
        </div>
        <div>
          <label className={lbl}>K8s Namespace</label>
          <input data-testid="input-k8s-namespace" className={cn(field, "font-mono text-xs")} value={namespace} onChange={(e) => setNamespace(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={lbl}>EVPN VNI</label>
            <input className={cn(field, "font-mono text-xs")} value={vni} onChange={(e) => setVni(e.target.value)} />
          </div>
          <div>
            <label className={lbl}>GPU Rails</label>
            <select className={cn(field, "font-mono text-xs")} value={rails} onChange={(e) => setRails(e.target.value)}>
              <option value="4">4 Rails</option>
              <option value="8">8 Rails</option>
              <option value="16">16 Rails</option>
            </select>
          </div>
        </div>
        <div className="col-span-2">
          <label className={lbl}>Database / Checkpoint Storage Binding</label>
          <select className={cn(field, "text-xs")} value={storageBackend} onChange={(e) => setStorageBackend(e.target.value)}>
            <option value="postgres-vector-nvmeof">PostgreSQL Vector DB + NVMe-oF RDMA</option>
            <option value="checkpoint-lustre-tier0">Distributed Checkpoint DB + Tier-0 NVMe</option>
          </select>
        </div>
      </div>

      {/* Visual Mapping Pipeline */}
      <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-secondary/50 p-2.5 font-mono text-[10px]">
        <div className="flex items-center gap-2 text-[hsl(212_96%_70%)]">
          <Layers className="h-3.5 w-3.5 shrink-0" />
          <div className="min-w-0">
            <div className="truncate font-semibold">K8s Containers</div>
            <div className="truncate text-muted-foreground">{namespace}</div>
          </div>
        </div>
        <div className="flex items-center gap-2 text-primary">
          <Server className="h-3.5 w-3.5 shrink-0" />
          <div className="min-w-0">
            <div className="truncate font-semibold">{rails}-Rail Fabric</div>
            <div className="truncate text-muted-foreground">VNI {vni}</div>
          </div>
        </div>
        <div className="flex items-center gap-2 text-[hsl(238_88%_76%)]">
          <Database className="h-3.5 w-3.5 shrink-0" />
          <div className="min-w-0">
            <div className="truncate font-semibold">Database Tier</div>
            <div className="truncate text-muted-foreground">NVMe-oF RDMA</div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {clusterId && (
          <button
            data-testid="button-inject-k8s-db"
            className={btn.glow}
            disabled={injecting}
            onClick={injectK8sAndDbNodes}
          >
            <PlusCircle className="h-3.5 w-3.5" />
            {injecting ? "Mapping nodes..." : "Map K8s & Database to Canvas"}
          </button>
        )}
        <button data-testid="button-download-k8s-yaml" className={btn.ghost} onClick={downloadYaml}>
          <Download className="h-3.5 w-3.5" />
          Download YAML
        </button>
        <button
          data-testid="button-copy-k8s-yaml"
          className={btn.ghost}
          onClick={() => {
            navigator.clipboard.writeText(yamlManifest);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>

      <div className="overflow-hidden rounded-lg border border-white/10 bg-[hsl(224_34%_3.5%)]">
        <div className="flex items-center justify-between border-b border-white/[0.06] px-3 py-1.5 font-mono text-[10px] text-muted-foreground">
          <span>fabric-k8s-mapping.yaml</span>
          <span>Multus · SR-IOV · BGP-EVPN · CSI DB</span>
        </div>
        <pre className="max-h-72 overflow-auto p-3 font-mono text-[11px] leading-relaxed text-foreground/85">
          {yamlManifest}
        </pre>
      </div>
    </div>
  );
}
