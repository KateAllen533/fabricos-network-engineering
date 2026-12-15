import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const enterpriseIntegrationsTable = pgTable("enterprise_integrations", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  category: text("category").notNull(),
  vendor: text("vendor").notNull(),
  protocol: text("protocol").notNull(),
  endpointUrl: text("endpoint_url").notNull(),
  syncMode: text("sync_mode").notNull().default("bidirectional"),
  status: text("status").notNull().default("connected"),
  description: text("description").notNull(),
  capabilities: text("capabilities").array().notNull().default([]),
  lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
});

export const integrationPlanStepsTable = pgTable("integration_plan_steps", {
  id: serial("id").primaryKey(),
  phaseNumber: integer("phase_number").notNull(),
  phaseTitle: text("phase_title").notNull(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  ownerTeam: text("owner_team").notNull(),
  targetSystems: text("target_systems").array().notNull().default([]),
  deliverable: text("deliverable").notNull(),
  status: text("status").notNull().default("not_started"),
});

export const insertEnterpriseIntegrationSchema = createInsertSchema(enterpriseIntegrationsTable).omit({
  id: true,
});
export type InsertEnterpriseIntegration = z.infer<typeof insertEnterpriseIntegrationSchema>;
export type EnterpriseIntegrationRow = typeof enterpriseIntegrationsTable.$inferSelect;

export const insertIntegrationPlanStepSchema = createInsertSchema(integrationPlanStepsTable).omit({
  id: true,
});
export type InsertIntegrationPlanStep = z.infer<typeof insertIntegrationPlanStepSchema>;
export type IntegrationPlanStepRow = typeof integrationPlanStepsTable.$inferSelect;
