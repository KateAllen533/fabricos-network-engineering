import { pgTable, serial, text, integer, doublePrecision } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { clustersTable } from "./clusters";

export const topologyNodesTable = pgTable("topology_nodes", {
  id: serial("id").primaryKey(),
  clusterId: integer("cluster_id")
    .notNull()
    .references(() => clustersTable.id, { onDelete: "cascade" }),
  hostname: text("hostname").notNull(),
  role: text("role").notNull(),
  vendor: text("vendor").notNull(),
  model: text("model").notNull(),
  layer: text("layer").notNull().default("physical"),
  mgmtIp: text("mgmt_ip").notNull(),
  asn: integer("asn"),
  portCapacity: text("port_capacity").notNull().default("64x400G OSFP"),
  status: text("status").notNull().default("online"),
  utilizationPct: doublePrecision("utilization_pct").notNull().default(42.0),
  posX: doublePrecision("pos_x").notNull().default(120),
  posY: doublePrecision("pos_y").notNull().default(120),
  discoveredVia: text("discovered_via").notNull().default("LLDP + gNMI"),
});

export const topologyLinksTable = pgTable("topology_links", {
  id: serial("id").primaryKey(),
  clusterId: integer("cluster_id")
    .notNull()
    .references(() => clustersTable.id, { onDelete: "cascade" }),
  sourceNodeId: integer("source_node_id")
    .notNull()
    .references(() => topologyNodesTable.id, { onDelete: "cascade" }),
  targetNodeId: integer("target_node_id")
    .notNull()
    .references(() => topologyNodesTable.id, { onDelete: "cascade" }),
  sourcePort: text("source_port").notNull(),
  targetPort: text("target_port").notNull(),
  protocol: text("protocol").notNull(),
  speedGbps: integer("speed_gbps").notNull().default(400),
  latencyUs: doublePrecision("latency_us").notNull().default(0.85),
  utilizationPct: doublePrecision("utilization_pct").notNull().default(54.2),
  status: text("status").notNull().default("up"),
  layer: text("layer").notNull().default("physical"),
});

export const insertTopologyNodeSchema = createInsertSchema(topologyNodesTable).omit({ id: true });
export type InsertTopologyNode = z.infer<typeof insertTopologyNodeSchema>;
export type TopologyNodeRow = typeof topologyNodesTable.$inferSelect;

export const insertTopologyLinkSchema = createInsertSchema(topologyLinksTable).omit({ id: true });
export type InsertTopologyLink = z.infer<typeof insertTopologyLinkSchema>;
export type TopologyLinkRow = typeof topologyLinksTable.$inferSelect;
