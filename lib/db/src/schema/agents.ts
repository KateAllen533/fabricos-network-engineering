import { pgTable, serial, text, integer, jsonb, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { clustersTable } from "./clusters";

export interface AgentStepJson {
  step: number;
  action: string;
  detail: string;
  status: string;
  durationMs: number;
}

export const agentRunsTable = pgTable("agent_runs", {
  id: serial("id").primaryKey(),
  clusterId: integer("cluster_id").references(() => clustersTable.id, { onDelete: "set null" }),
  clusterName: text("cluster_name").notNull(),
  agentType: text("agent_type").notNull(),
  title: text("title").notNull(),
  status: text("status").notNull().default("completed"),
  summary: text("summary").notNull(),
  nodesDiscovered: integer("nodes_discovered").notNull().default(0),
  linksMapped: integer("links_mapped").notNull().default(0),
  steps: jsonb("steps").$type<AgentStepJson[]>().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertAgentRunSchema = createInsertSchema(agentRunsTable).omit({
  id: true,
  createdAt: true,
});
export type InsertAgentRun = z.infer<typeof insertAgentRunSchema>;
export type AgentRunRow = typeof agentRunsTable.$inferSelect;
