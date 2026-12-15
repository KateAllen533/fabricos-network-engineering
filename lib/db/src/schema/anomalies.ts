import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { clustersTable } from "./clusters";

export const networkAnomaliesTable = pgTable("network_anomalies", {
  id: serial("id").primaryKey(),
  clusterId: integer("cluster_id")
    .notNull()
    .references(() => clustersTable.id, { onDelete: "cascade" }),
  clusterName: text("cluster_name").notNull(),
  nodeHostname: text("node_hostname").notNull(),
  severity: text("severity").notNull(),
  category: text("category").notNull(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  metricValue: text("metric_value").notNull(),
  predictedImpact: text("predicted_impact").notNull(),
  recommendedAction: text("recommended_action").notNull(),
  status: text("status").notNull().default("active"),
  remediationLog: text("remediation_log"),
  detectedAt: timestamp("detected_at", { withTimezone: true }).notNull().defaultNow(),
  remediatedAt: timestamp("remediated_at", { withTimezone: true }),
});

export const insertNetworkAnomalySchema = createInsertSchema(networkAnomaliesTable).omit({
  id: true,
  detectedAt: true,
});
export type InsertNetworkAnomaly = z.infer<typeof insertNetworkAnomalySchema>;
export type NetworkAnomalyRow = typeof networkAnomaliesTable.$inferSelect;
