# FabricOS — Autonomous AI Network Engineering

**Live Platform**: [https://networkingreatagain.com/](https://networkingreatagain.com/)  
**Author & Principal Architect**: Kate Allen  

FabricOS is an autonomous AI network engineering and automated topology mapping platform built for enterprise GPU and TPU data center clusters. Engineers describe network architecture intent in plain English and FabricOS compiles non-blocking 3D topologies, multi-vendor configurations, Kubernetes RDMA manifests, real-time spine-leaf telemetry, hardware bills of materials, and native Visio, Draw.io, and Figma exports.

## Key Capabilities

- **AI Design Studio**: Compile plain-English fabric intent into full multi-tier GPU/TPU topologies, hardware BOMs, formal pre-flight validation checks, and vendor configurations.
- **Interactive 3D/Iconic Topology Mapping Studio**: Distinct hardware shapes for InfiniBand Spine Switches, 1U Leaf Switches, Circular Core Routers, Vertical GPU Server Racks, 3D Isometric TPU Cubes, Optical Circuit Switch Prisms, 7-Sided Kubernetes Shields, and Stacked 3D Database Cylinders — with full Light & Dark mode.
- **Multi-Vendor Fabric Synthesis**:
  - **NVIDIA UFM / Quantum-2 / Quantum-X800** (InfiniBand NDR 400G / XDR 800G, SHARP v3, Adaptive Routing)
  - **Juniper Networks** (Junos OS Evolved, QFX5240-64OD, PTX10008, Apstra BGP-EVPN, Dynamic Load Balancing)
  - **Microsoft Azure** (Azure Managed Network Fabric Bicep, ExpressRoute Direct 400G, Azure SONiC, AKS Azure CNI RDMA, Managed Lustre)
  - **Arista EOS, Cisco NX-OS, SONiC, and Google TPU OCS**
- **Fabric & Kubernetes Container Mapping**: Generates `NicClusterPolicy`, `SriovNetwork`, `CiliumBGPClusterConfig`, `StorageClass` (NVMe-oF RDMA), and distributed trainer `StatefulSet` manifests.
- **Real-Time Spine-Leaf Telemetry Analysis**: Live 500ms uplink/downlink throughput visualization, oversubscription ratio calculation, optic Rx power margins, and ECN/PFC congestion tracking.
- **Automated Diagram Export**: Export discovered and designed fabrics directly to **Draw.io (`.drawio`)**, **Microsoft Visio (`.vdx`)**, **Figma Vector SVG (`.svg`)**, and **Figma JSON**.
- **Bring Your Own Models (BYOM), Bring Your Own Agents (BYOA) & Signed Code**: Configure custom OpenAI, Anthropic Claude, Google Gemini, Azure OpenAI, or local vLLM endpoints and custom autonomous agents — with automatic cryptographic code signing (`Signed-off-by: Kate Allen`).

## Tech Stack

- **Frontend**: React, TypeScript, Vite, Tailwind CSS, Recharts, TanStack Query
- **Backend**: Express 5, TypeScript, PostgreSQL, Drizzle ORM
- **Monorepo**: pnpm workspaces

---

```text
Signed-off-by: Kate Allen <Globaltechnologyconsultingllc@gmail.com>
Author: Kate Allen | Key-ID: FABOS-KA-ED25519-01
Website: https://networkingreatagain.com/
```
