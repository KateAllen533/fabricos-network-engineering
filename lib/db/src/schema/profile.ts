import { pgTable, serial, text, integer, real, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const userProfilesTable = pgTable("user_profiles", {
  id: serial("id").primaryKey(),
  displayName: text("display_name").notNull().default("Kate Allen"),
  email: text("email").notNull().default("Globaltechnologyconsultingllc@gmail.com"),
  roleTitle: text("role_title").notNull().default("Principal Network Architect"),
  organization: text("organization").notNull().default("Global Technology Consulting LLC"),
  signingEnabled: boolean("signing_enabled").notNull().default(true),
  signingKeyId: text("signing_key_id").notNull().default("FABOS-KA-ED25519-01"),
  signatureLine: text("signature_line").notNull().default("Signed-off-by: Kate Allen <Globaltechnologyconsultingllc@gmail.com>"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const customModelsTable = pgTable("custom_models", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  provider: text("provider").notNull(), // openai | anthropic | gemini | azure_openai | custom_openai
  modelId: text("model_id").notNull(),
  endpointUrl: text("endpoint_url").notNull().default(""),
  apiKey: text("api_key").notNull().default(""),
  temperature: real("temperature").notNull().default(0.2),
  maxTokens: integer("max_tokens").notNull().default(8192),
  isDefault: boolean("is_default").notNull().default(false),
  status: text("status").notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const customAgentsTable = pgTable("custom_agents", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  specialty: text("specialty").notNull().default("design_studio"),
  modelConfigId: integer("model_config_id").references(() => customModelsTable.id, { onDelete: "set null" }),
  endpointUrl: text("endpoint_url").notNull().default(""),
  systemPrompt: text("system_prompt").notNull().default(""),
  autonomyLevel: integer("autonomy_level").notNull().default(4),
  enabled: boolean("enabled").notNull().default(true),
  signedBy: text("signed_by").notNull().default("Kate Allen"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertUserProfileSchema = createInsertSchema(userProfilesTable).omit({ id: true, updatedAt: true });
export const insertCustomModelSchema = createInsertSchema(customModelsTable).omit({ id: true, createdAt: true });
export const insertCustomAgentSchema = createInsertSchema(customAgentsTable).omit({ id: true, createdAt: true });

export type UserProfileRow = typeof userProfilesTable.$inferSelect;
export type CustomModelRow = typeof customModelsTable.$inferSelect;
export type CustomAgentRow = typeof customAgentsTable.$inferSelect;
export type InsertUserProfile = z.infer<typeof insertUserProfileSchema>;
export type InsertCustomModel = z.infer<typeof insertCustomModelSchema>;
export type InsertCustomAgent = z.infer<typeof insertCustomAgentSchema>;
