import { pgTable, serial, text, integer, doublePrecision, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const clustersTable = pgTable("clusters", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  datacenter: text("datacenter").notNull(),
  acceleratorType: text("accelerator_type").notNull(),
  acceleratorCount: integer("accelerator_count").notNull(),
  fabricType: text("fabric_type").notNull(),
  topologyArchitecture: text("topology_architecture").notNull(),
  autonomyLevel: integer("autonomy_level").notNull().default(3),
  healthScore: doublePrecision("health_score").notNull().default(98.4),
  status: text("status").notNull().default("healthy"),
  bandwidthTbps: doublePrecision("bandwidth_tbps").notNull().default(51.2),
  intentPolicy: text("intent_policy").notNull().default("Zero-drop RDMA rail-optimized Clos with automated ECN/PFC tuning and BGP-EVPN multi-tenant isolation."),
  generatedConfig: text("generated_config").notNull().default(""),
  lastMappedAt: timestamp("last_mapped_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertClusterSchema = createInsertSchema(clustersTable).omit({
  id: true,
  createdAt: true,
});
export type InsertCluster = z.infer<typeof insertClusterSchema>;
export type ClusterRow = typeof clustersTable.$inferSelect;
