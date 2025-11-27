import { sql } from "drizzle-orm";
import { 
  pgTable, 
  text, 
  varchar, 
  timestamp, 
  integer, 
  jsonb, 
  index,
  pgEnum
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Enums
export const messageDirectionEnum = pgEnum("message_direction", ["IN", "OUT"]);
export const messageStatusEnum = pgEnum("message_status", [
  "pendente",
  "enviada",
  "entregue",
  "lida",
  "falhou"
]);

// Departments Table - Central tenant/department management
export const departments = pgTable("departments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  apiKeyHash: text("api_key_hash").notNull().unique(), // bcrypt hash of API key
  apiKeyFingerprint: text("api_key_fingerprint").notNull().unique(), // SHA-256 for fast indexed lookup
  monthlyBudgetLimit: integer("monthly_budget_limit").default(0), // em centavos
  isActive: integer("is_active").notNull().default(1), // 1 = active, 0 = inactive
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => ({
  nameIdx: index("dept_name_idx").on(table.name),
  apiKeyFingerprintIdx: index("dept_api_key_fingerprint_idx").on(table.apiKeyFingerprint), // Fast lookup index
}));

// Channels Table - WhatsApp phone numbers linked to departments
export const channels = pgTable("channels", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  departmentId: varchar("department_id").notNull().references(() => departments.id, { onDelete: "cascade" }),
  phoneNumber: text("phone_number").notNull(), // e.g., "551199999001"
  metaPhoneId: text("meta_phone_id").notNull(), // WhatsApp Business Phone Number ID from Meta
  metaWabaId: text("meta_waba_id"), // WhatsApp Business Account ID (for fetching templates)
  metaToken: text("meta_token").notNull(), // Access token for this specific number
  isActive: integer("is_active").notNull().default(1),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => ({
  deptIdx: index("channel_dept_idx").on(table.departmentId),
  phoneIdx: index("channel_phone_idx").on(table.phoneNumber),
  metaPhoneIdx: index("channel_meta_phone_idx").on(table.metaPhoneId),
}));

// CentralMessages Table - Unified message log across all departments
export const centralMessages = pgTable("central_messages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  channelId: varchar("channel_id").notNull().references(() => channels.id, { onDelete: "cascade" }),
  departmentId: varchar("department_id").notNull().references(() => departments.id, { onDelete: "cascade" }),
  contactPhone: text("contact_phone").notNull(), // recipient or sender phone
  direction: messageDirectionEnum("direction").notNull(),
  status: messageStatusEnum("status").notNull().default("pendente"),
  content: text("content"), // message text content
  messageType: text("message_type").notNull().default("text"), // text, template, image, etc
  templateName: text("template_name"), // if type is template
  templateCategory: text("template_category"), // MARKETING, UTILITY, AUTHENTICATION (snapshot at send-time)
  templateVariables: jsonb("template_variables"), // array of variables
  isFreeMessage: integer("is_free_message").default(0), // 1 if message was sent in 24h CSW (free), 0 otherwise
  metaMessageId: text("meta_message_id"), // wamid from Meta
  metadata: jsonb("metadata"), // custom data from client system (e.g., boleto_id)
  errorMessage: text("error_message"), // if status is failed
  errorCode: text("error_code"), // error code from Meta API (e.g., 131047)
  costCents: integer("cost_cents"), // cost in BRL cents (Brazilian Real) - NULL until finalized on delivery
  exchangeRateBRL: text("exchange_rate_brl"), // USD to BRL exchange rate used for conversion (e.g., "5.25")
  costFinalizedAt: timestamp("cost_finalized_at"), // timestamp when cost was finalized (prevents double-charging)
  sentAt: timestamp("sent_at"),
  deliveredAt: timestamp("delivered_at"),
  readAt: timestamp("read_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => ({
  channelIdx: index("msg_channel_idx").on(table.channelId),
  deptIdx: index("msg_dept_idx").on(table.departmentId),
  contactIdx: index("msg_contact_idx").on(table.contactPhone),
  statusIdx: index("msg_status_idx").on(table.status),
  createdIdx: index("msg_created_idx").on(table.createdAt),
  metaIdIdx: index("msg_meta_id_idx").on(table.metaMessageId),
}));

// ApiLogs Table - Audit trail for all API requests
export const apiLogs = pgTable("api_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  departmentId: varchar("department_id").notNull().references(() => departments.id, { onDelete: "cascade" }),
  endpoint: text("endpoint").notNull(), // e.g., "/api/v1/send"
  method: text("method").notNull(), // GET, POST, etc
  requestPayload: jsonb("request_payload"), // incoming request body
  responseStatus: integer("response_status").notNull(), // 200, 400, etc
  responseBody: jsonb("response_body"), // response sent back
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  errorMessage: text("error_message"),
  processingTimeMs: integer("processing_time_ms"), // time taken to process request
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (table) => ({
  deptIdx: index("api_log_dept_idx").on(table.departmentId),
  endpointIdx: index("api_log_endpoint_idx").on(table.endpoint),
  statusIdx: index("api_log_status_idx").on(table.responseStatus),
  createdIdx: index("api_log_created_idx").on(table.createdAt),
}));

// MessageTemplates Table - Reusable message templates per department
export const messageTemplates = pgTable("message_templates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  departmentId: varchar("department_id").notNull().references(() => departments.id, { onDelete: "cascade" }),
  name: text("name").notNull(), // display name
  templateCode: text("template_code").notNull(), // Meta template name/code
  category: text("category").notNull().default("UTILITY"), // UTILITY, MARKETING, AUTHENTICATION
  language: text("language").notNull().default("pt_BR"),
  content: text("content").notNull(), // template content with {{1}}, {{2}} placeholders
  variableCount: integer("variable_count").notNull().default(0), // number of variables
  isActive: integer("is_active").notNull().default(1),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => ({
  deptIdx: index("template_dept_idx").on(table.departmentId),
  nameIdx: index("template_name_idx").on(table.name),
  codeIdx: index("template_code_idx").on(table.templateCode),
}));

// WebhooksConfig Table - Callback URLs per department for status updates
export const webhooksConfig = pgTable("webhooks_config", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  departmentId: varchar("department_id").notNull().references(() => departments.id, { onDelete: "cascade" }),
  callbackUrl: text("callback_url").notNull(), // where to send status updates
  events: jsonb("events").notNull(), // array of events: ["message.sent", "message.delivered", "message.read"]
  isActive: integer("is_active").notNull().default(1),
  secret: text("secret"), // optional secret for webhook signature validation
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => ({
  deptIdx: index("webhook_dept_idx").on(table.departmentId),
}));

// Contacts Table - Saved contacts per department
export const contacts = pgTable("contacts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  departmentId: varchar("department_id").notNull().references(() => departments.id, { onDelete: "cascade" }),
  name: text("name").notNull(), // contact name
  phoneNumber: text("phone_number").notNull(), // normalized phone number (e.g., "5543991404900")
  isActive: integer("is_active").notNull().default(1), // 1 = active, 0 = inactive
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => ({
  deptIdx: index("contact_dept_idx").on(table.departmentId),
  phoneIdx: index("contact_phone_idx").on(table.phoneNumber),
  nameIdx: index("contact_name_idx").on(table.name),
}));

// MetaGlobalCredentials Table - Global Meta WhatsApp API credentials (single row)
// Sensitive fields (appSecret, webhookVerifyToken) are encrypted with AES-256-GCM
export const metaGlobalCredentials = pgTable("meta_global_credentials", {
  id: varchar("id").primaryKey().default(sql`'global'`), // Single row with fixed ID
  wabaId: text("waba_id").notNull(), // WhatsApp Business Account ID
  appId: text("app_id").notNull(), // Meta App ID
  appSecretCipher: text("app_secret_cipher").notNull(), // Base64 of AES-256-GCM ciphertext
  appSecretIv: text("app_secret_iv").notNull(), // Base64 of initialization vector
  webhookCallbackUrl: text("webhook_callback_url").notNull(), // Public webhook URL
  webhookVerifyTokenCipher: text("webhook_verify_token_cipher").notNull(), // Encrypted verify token
  webhookVerifyTokenIv: text("webhook_verify_token_iv").notNull(), // IV for verify token
  apiVersion: text("api_version").notNull().default("v21.0"), // Meta API version
  keyVersion: integer("key_version").notNull().default(1), // Encryption key version for rotation
  lastRotatedAt: timestamp("last_rotated_at"), // Last time secrets were rotated
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// Relations
export const departmentsRelations = relations(departments, ({ many }) => ({
  channels: many(channels),
  messages: many(centralMessages),
  apiLogs: many(apiLogs),
  webhooks: many(webhooksConfig),
  templates: many(messageTemplates),
  contacts: many(contacts),
}));

export const messageTemplatesRelations = relations(messageTemplates, ({ one }) => ({
  department: one(departments, {
    fields: [messageTemplates.departmentId],
    references: [departments.id],
  }),
}));

export const channelsRelations = relations(channels, ({ one, many }) => ({
  department: one(departments, {
    fields: [channels.departmentId],
    references: [departments.id],
  }),
  messages: many(centralMessages),
}));

export const centralMessagesRelations = relations(centralMessages, ({ one }) => ({
  channel: one(channels, {
    fields: [centralMessages.channelId],
    references: [channels.id],
  }),
  department: one(departments, {
    fields: [centralMessages.departmentId],
    references: [departments.id],
  }),
}));

export const apiLogsRelations = relations(apiLogs, ({ one }) => ({
  department: one(departments, {
    fields: [apiLogs.departmentId],
    references: [departments.id],
  }),
}));

export const webhooksConfigRelations = relations(webhooksConfig, ({ one }) => ({
  department: one(departments, {
    fields: [webhooksConfig.departmentId],
    references: [departments.id],
  }),
}));

export const contactsRelations = relations(contacts, ({ one }) => ({
  department: one(departments, {
    fields: [contacts.departmentId],
    references: [departments.id],
  }),
}));

// Insert Schemas with Zod validation
export const insertDepartmentSchema = createInsertSchema(departments).omit({
  id: true,
  apiKeyHash: true, // will be generated server-side
  apiKeyFingerprint: true, // will be generated server-side
  createdAt: true,
  updatedAt: true,
}).extend({
  name: z.string().min(2, "Nome deve ter no mínimo 2 caracteres").max(100),
  monthlyBudgetLimit: z.number().int().min(0).optional(),
  isActive: z.number().int().min(0).max(1).optional(),
});

export const insertChannelSchema = createInsertSchema(channels).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  departmentId: z.string().uuid("Department ID inválido"),
  phoneNumber: z.string()
    .transform(val => val.replace(/\D/g, '')) // Remove all non-digits (parênteses, espaços, hífens)
    .pipe(z.string().regex(/^\d{10,15}$/, "Número de telefone inválido (deve ter 10-15 dígitos)")),
  metaPhoneId: z.string().min(1, "Meta Phone ID obrigatório"),
  metaToken: z.string().min(10, "Meta Token obrigatório"),
  isActive: z.number().int().min(0).max(1).optional(),
});

export const insertMessageSchema = createInsertSchema(centralMessages).omit({
  id: true,
  channelId: true,
  departmentId: true,
  contactPhone: true, // set from 'to' field server-side
  direction: true, // always 'OUT' for send endpoint
  status: true,
  metaMessageId: true,
  errorMessage: true,
  costCents: true,
  sentAt: true,
  deliveredAt: true,
  readAt: true,
  createdAt: true,
}).extend({
  to: z.string()
    .transform(val => val.replace(/\D/g, '')) // Remove all non-digits
    .pipe(z.string().regex(/^\d{10,15}$/, "Número de telefone destinatário inválido (deve ter 10-15 dígitos com código do país)")),
  type: z.enum(["text", "template", "image", "document"]).default("text"),
  content: z.string().optional(),
  templateName: z.string().optional(),
  templateVariables: z.array(z.string()).optional(),
  metadata: z.record(z.any()).optional(),
});

export const insertWebhookConfigSchema = createInsertSchema(webhooksConfig).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  departmentId: z.string().uuid("Department ID inválido"),
  callbackUrl: z.string().url("URL de callback inválida"),
  events: z.array(z.string()).min(1, "Pelo menos um evento deve ser configurado"),
  isActive: z.number().int().min(0).max(1).optional(),
  secret: z.string().optional(),
});

export const insertMessageTemplateSchema = createInsertSchema(messageTemplates).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  departmentId: z.string().uuid("Department ID inválido"),
  name: z.string().min(2, "Nome deve ter no mínimo 2 caracteres").max(100),
  templateCode: z.string().min(1, "Código do template obrigatório"),
  category: z.enum(["UTILITY", "MARKETING", "AUTHENTICATION"]).default("UTILITY"),
  language: z.string().default("pt_BR"),
  content: z.string().min(1, "Conteúdo do template obrigatório"),
  variableCount: z.number().int().min(0).default(0),
  isActive: z.number().int().min(0).max(1).optional(),
});

export const insertMetaCredentialsSchema = createInsertSchema(metaGlobalCredentials).omit({
  id: true,
  appSecretCipher: true, // encrypted server-side
  appSecretIv: true,
  webhookVerifyTokenCipher: true, // encrypted server-side
  webhookVerifyTokenIv: true,
  keyVersion: true,
  lastRotatedAt: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  wabaId: z.string().min(1, "WABA ID obrigatório"),
  appId: z.string().min(1, "App ID obrigatório"),
  // Secrets are optional on update - only re-encrypt if provided (prevents corruption)
  appSecret: z.string().min(10, "App Secret obrigatório (mínimo 10 caracteres)").optional(),
  webhookCallbackUrl: z.string().url("URL de webhook inválida"),
  webhookVerifyToken: z.string().min(8, "Token de verificação obrigatório (mínimo 8 caracteres)").optional(),
  apiVersion: z.string().regex(/^v\d+\.\d+$/, "Versão da API inválida (formato: vX.Y)").default("v21.0"),
});

export const insertContactSchema = createInsertSchema(contacts).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  departmentId: z.string().uuid("Department ID inválido"),
  name: z.string().min(2, "Nome deve ter no mínimo 2 caracteres").max(100, "Nome muito longo"),
  phoneNumber: z.string()
    .transform(val => val.replace(/\D/g, '')) // Remove all non-digits
    .pipe(z.string().regex(/^\d{10,15}$/, "Número de telefone inválido (deve ter 10-15 dígitos)")),
  isActive: z.number().int().min(0).max(1).optional(),
});

// TypeScript Types
export type Department = typeof departments.$inferSelect;
export type InsertDepartment = z.infer<typeof insertDepartmentSchema>;

export type Channel = typeof channels.$inferSelect;
export type InsertChannel = z.infer<typeof insertChannelSchema>;

export type CentralMessage = typeof centralMessages.$inferSelect;
export type InsertMessage = z.infer<typeof insertMessageSchema>;

export type ApiLog = typeof apiLogs.$inferSelect;

export type WebhookConfig = typeof webhooksConfig.$inferSelect;
export type InsertWebhookConfig = z.infer<typeof insertWebhookConfigSchema>;

export type MessageTemplate = typeof messageTemplates.$inferSelect;
export type InsertMessageTemplate = z.infer<typeof insertMessageTemplateSchema>;

export type MetaGlobalCredentials = typeof metaGlobalCredentials.$inferSelect;
export type InsertMetaCredentials = z.infer<typeof insertMetaCredentialsSchema>;

export type Contact = typeof contacts.$inferSelect;
export type InsertContact = z.infer<typeof insertContactSchema>;

// Masked version of credentials for API responses (never returns plaintext secrets)
export interface MaskedMetaCredentials {
  id: string;
  wabaId: string;
  appId: string;
  appSecretMasked: string; // e.g., "***abc123"
  webhookCallbackUrl: string;
  webhookVerifyTokenMasked: string; // e.g., "***xyz789"
  apiVersion: string;
  keyVersion: number;
  lastRotatedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

// API Response Types
export interface SendMessageRequest {
  to: string;
  type: "text" | "template" | "image" | "document";
  content?: string;
  templateName?: string;
  templateVariables?: string[];
  metadata?: Record<string, any>;
}

export interface SendMessageResponse {
  success: boolean;
  messageId: string;
  status: string;
  error?: string;
}

export interface DepartmentWithApiKey extends Department {
  apiKey?: string; // plain text API key (only returned on creation)
}
