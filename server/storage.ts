import { 
  departments,
  channels,
  centralMessages,
  apiLogs,
  webhooksConfig,
  messageTemplates,
  contacts,
  type Department,
  type InsertDepartment,
  type Channel,
  type InsertChannel,
  type CentralMessage,
  type ApiLog,
  type WebhookConfig,
  type InsertWebhookConfig,
  type MessageTemplate,
  type InsertMessageTemplate,
  type Contact,
  type InsertContact,
  type DepartmentWithApiKey,
  type MetaGlobalCredentials,
  type InsertMetaCredentials,
  type MaskedMetaCredentials,
  metaGlobalCredentials,
} from "@shared/schema";
import { db } from "./db";
import { eq, and, desc, sql, isNull, isNotNull } from "drizzle-orm";
import bcrypt from "bcrypt";
import { nanoid } from "nanoid";
import crypto from "crypto";
import { encrypt, decrypt, maskSecret } from "./utils/crypto";

const SALT_ROUNDS = 12; // bcrypt salt rounds for API key hashing

/**
 * Create SHA-256 fingerprint of API key for fast indexed lookup
 * This allows constant-time database lookup before expensive bcrypt verification
 */
function createApiKeyFingerprint(apiKey: string): string {
  return crypto.createHash('sha256').update(apiKey).digest('hex');
}

/**
 * Normalize phone number to E.164 format for Brazil (Meta standard)
 * - Removes spaces, hyphens, parentheses
 * - Converts 13-digit format to 12-digit Meta format
 * - Ensures consistent format: 55 + DDD (2 digits) + number (8 digits without extra 9)
 * 
 * Logic:
 *   1. Strip non-digits
 *   2. If 13 digits starting with "55", remove the extra "9" digit (position 4)
 *      Example: 5543991404900 -> 554391404900 (Meta format)
 *   3. If doesn't start with "55", add country code
 * 
 * Examples:
 *   5543991404900 (13 digits) -> 554391404900 (removes extra 9 at position 4)
 *   554391404900 (12 digits) -> 554391404900 (already correct)
 *   43991404900 (11 digits) -> 5543991404900 (adds country code)
 */
export function normalizePhoneNumber(phone: string): string {
  const original = phone;
  
  // Remove all non-digit characters
  let normalized = phone.replace(/\D/g, '');
  
  // Brazilian mobile numbers can be:
  // - 13 digits: 55 + DDD (2) + 9 + number (8) = user input format
  // - 12 digits: 55 + DDD (2) + number (8) = Meta API format
  // We normalize to Meta format (12 digits) by removing the extra "9"
  if (normalized.length === 13 && normalized.startsWith('55')) {
    // Remove the extra "9" at position 4 (after 55 + DDD)
    // Example: 5543991404900 -> 554391404900
    normalized = normalized.substring(0, 4) + normalized.substring(5);
    console.log(`[PhoneNormalization] ${original} (13 digits) -> ${normalized} (12 digits, removed extra 9)`);
  }
  
  // Ensure it starts with country code 55
  if (!normalized.startsWith('55') && normalized.length >= 10) {
    console.log(`[PhoneNormalization] ${original} -> 55${normalized} (added country code)`);
    normalized = '55' + normalized;
  }
  
  return normalized;
}

/**
 * Storage Interface - Defines all CRUD operations for NexusCore
 */
export interface IStorage {
  // Department operations
  createDepartment(department: InsertDepartment): Promise<DepartmentWithApiKey>;
  getDepartment(id: string): Promise<Department | undefined>;
  getDepartmentByApiKey(apiKey: string): Promise<Department | undefined>;
  listDepartments(): Promise<Department[]>;
  updateDepartment(id: string, updates: Partial<InsertDepartment>): Promise<Department | undefined>;
  deleteDepartment(id: string): Promise<boolean>;

  // Channel operations
  createChannel(channel: InsertChannel): Promise<Channel>;
  getChannel(id: string): Promise<Channel | undefined>;
  getAllChannels(): Promise<(Channel & { department?: Department })[]>;
  getChannelsByDepartment(departmentId: string): Promise<Channel[]>;
  getActiveChannelForDepartment(departmentId: string): Promise<Channel | undefined>;
  getChannelByMetaPhoneNumberId(metaPhoneNumberId: string): Promise<Channel | undefined>;
  updateChannel(id: string, updates: Partial<InsertChannel>): Promise<Channel | undefined>;
  deleteChannel(id: string): Promise<boolean>;
  
  // Message operations
  createMessage(message: {
    departmentId: string;
    channelId: string;
    direction: 'IN' | 'OUT';
    contactPhone: string;
    status?: 'pendente' | 'enviada' | 'entregue' | 'lida' | 'falhou';
    content?: string | null;
    messageType?: string;
    templateName?: string | null;
    templateCategory?: string | null;
    templateVariables?: any;
    isFreeMessage?: number;
    metaMessageId?: string | null;
    metadata?: any;
    errorMessage?: string | null;
    errorCode?: string | null;
    costCents?: number;
    exchangeRateBRL?: string | null;
    sentAt?: Date | null;
    deliveredAt?: Date | null;
    readAt?: Date | null;
  }): Promise<CentralMessage>;
  getMessage(id: string): Promise<CentralMessage | undefined>;
  getMessagesByDepartment(departmentId: string, limit?: number): Promise<CentralMessage[]>;
  getMessagesByContact(contactPhone: string): Promise<CentralMessage[]>;
  getMessageByMetaId(metaMessageId: string): Promise<CentralMessage | undefined>;
  getLastInboundTimestamp(departmentId: string, contactPhone: string): Promise<Date | null>;
  getMonthlySpendingByDepartment(departmentId: string, startDate: Date, endDate: Date): Promise<number>;
  setMessagePricing(
    id: string,
    pricing: {
      costCents: number;
      isFreeMessage: number;
      templateCategory?: string | null;
      exchangeRateBRL?: string | null;
      costFinalizedAt?: Date;
    }
  ): Promise<{ success: boolean; message?: CentralMessage }>;
  updateMessageStatus(
    id: string, 
    status: CentralMessage['status'],
    metaMessageId?: string,
    statusTimestamp?: Date,
    errorMessage?: string,
    errorCode?: string
  ): Promise<CentralMessage | undefined>;

  // API Logs operations
  createApiLog(log: Omit<ApiLog, 'id' | 'createdAt'>): Promise<ApiLog>;
  getApiLogsByDepartment(departmentId: string, limit?: number): Promise<ApiLog[]>;

  // Webhooks operations
  createWebhook(webhook: InsertWebhookConfig): Promise<WebhookConfig>;
  getWebhooksByDepartment(departmentId: string): Promise<WebhookConfig[]>;
  updateWebhook(id: string, updates: Partial<InsertWebhookConfig>): Promise<WebhookConfig | undefined>;
  deleteWebhook(id: string): Promise<boolean>;

  // Template operations
  createTemplate(template: InsertMessageTemplate): Promise<MessageTemplate>;
  getTemplate(id: string): Promise<MessageTemplate | undefined>;
  getTemplatesByDepartment(departmentId: string): Promise<MessageTemplate[]>;
  updateTemplate(id: string, updates: Partial<InsertMessageTemplate>): Promise<MessageTemplate | undefined>;
  deleteTemplate(id: string): Promise<boolean>;

  // Contact operations
  createContact(contact: InsertContact): Promise<Contact>;
  getContact(id: string): Promise<Contact | undefined>;
  getContactsByDepartment(departmentId: string): Promise<Contact[]>;
  updateContact(id: string, updates: Partial<InsertContact>): Promise<Contact | undefined>;
  deleteContact(id: string): Promise<boolean>;

  // Meta Global Credentials operations
  getMetaCredentials(): Promise<MaskedMetaCredentials | null>;
  getMetaCredentialsDecrypted(): Promise<{ appSecret: string; webhookVerifyToken: string } | null>;
  upsertMetaCredentials(credentials: InsertMetaCredentials): Promise<MaskedMetaCredentials>;
  deleteMetaCredentials(): Promise<boolean>;
}

/**
 * DatabaseStorage - PostgreSQL implementation using Drizzle ORM
 */
export class DatabaseStorage implements IStorage {
  
  // ========== DEPARTMENT OPERATIONS ==========
  
  async createDepartment(department: InsertDepartment): Promise<DepartmentWithApiKey> {
    // Generate a unique API key (format: sk_departmentname_randomstring)
    const departmentSlug = department.name.toLowerCase().replace(/\s+/g, '_').substring(0, 20);
    const apiKey = `sk_${departmentSlug}_${nanoid(32)}`;
    
    // Create SHA-256 fingerprint for fast indexed lookup
    const apiKeyFingerprint = createApiKeyFingerprint(apiKey);
    
    // Hash the API key with bcrypt for secure storage
    const apiKeyHash = await bcrypt.hash(apiKey, SALT_ROUNDS);

    const [newDepartment] = await db
      .insert(departments)
      .values({
        ...department,
        apiKeyHash,
        apiKeyFingerprint,
      })
      .returning();

    // Return department with plain-text API key (only shown once!)
    return {
      ...newDepartment,
      apiKey, // This is the ONLY time the plain API key is exposed
    };
  }

  async getDepartment(id: string): Promise<Department | undefined> {
    const [department] = await db
      .select()
      .from(departments)
      .where(eq(departments.id, id));
    return department || undefined;
  }

  async getDepartmentByApiKey(apiKey: string): Promise<Department | undefined> {
    // Create fingerprint for fast indexed lookup (O(1) instead of O(n))
    const fingerprint = createApiKeyFingerprint(apiKey);
    
    // Fast lookup using indexed fingerprint column
    const [department] = await db
      .select()
      .from(departments)
      .where(eq(departments.apiKeyFingerprint, fingerprint));
    
    if (!department) {
      return undefined;
    }
    
    // Verify with bcrypt for security (only one comparison instead of N)
    const isMatch = await bcrypt.compare(apiKey, department.apiKeyHash);
    
    if (!isMatch) {
      // Fingerprint collision (extremely rare with SHA-256, but handle it)
      console.warn('[Storage] API key fingerprint collision detected');
      return undefined;
    }
    
    return department;
  }

  async listDepartments(): Promise<Department[]> {
    return await db
      .select()
      .from(departments)
      .orderBy(desc(departments.createdAt));
  }

  async updateDepartment(id: string, updates: Partial<InsertDepartment>): Promise<Department | undefined> {
    const [updated] = await db
      .update(departments)
      .set({
        ...updates,
        updatedAt: new Date(),
      })
      .where(eq(departments.id, id))
      .returning();
    return updated || undefined;
  }

  async deleteDepartment(id: string): Promise<boolean> {
    const result = await db
      .delete(departments)
      .where(eq(departments.id, id));
    return result.rowCount !== null && result.rowCount > 0;
  }

  // ========== CHANNEL OPERATIONS ==========

  async createChannel(channel: InsertChannel): Promise<Channel> {
    const [newChannel] = await db
      .insert(channels)
      .values(channel)
      .returning();
    return newChannel;
  }

  async getChannel(id: string): Promise<Channel | undefined> {
    const [channel] = await db
      .select()
      .from(channels)
      .where(eq(channels.id, id));
    return channel || undefined;
  }

  async getChannelsByDepartment(departmentId: string): Promise<Channel[]> {
    return await db
      .select()
      .from(channels)
      .where(eq(channels.departmentId, departmentId))
      .orderBy(desc(channels.createdAt));
  }

  async getAllChannels(): Promise<(Channel & { department?: Department })[]> {
    const results = await db
      .select({
        channel: channels,
        department: departments,
      })
      .from(channels)
      .leftJoin(departments, eq(channels.departmentId, departments.id))
      .orderBy(desc(channels.createdAt));

    return results.map(row => ({
      ...row.channel,
      department: row.department || undefined,
    }));
  }

  async getActiveChannelForDepartment(departmentId: string): Promise<Channel | undefined> {
    const [channel] = await db
      .select()
      .from(channels)
      .where(
        and(
          eq(channels.departmentId, departmentId),
          eq(channels.isActive, 1)
        )
      )
      .limit(1);
    return channel || undefined;
  }

  async getChannelByMetaPhoneNumberId(metaPhoneNumberId: string): Promise<Channel | undefined> {
    const [channel] = await db
      .select()
      .from(channels)
      .where(eq(channels.metaPhoneId, metaPhoneNumberId));
    return channel || undefined;
  }

  async updateChannel(id: string, updates: Partial<InsertChannel>): Promise<Channel | undefined> {
    const [updated] = await db
      .update(channels)
      .set({
        ...updates,
        updatedAt: new Date(),
      })
      .where(eq(channels.id, id))
      .returning();
    return updated || undefined;
  }

  async deleteChannel(id: string): Promise<boolean> {
    const result = await db
      .delete(channels)
      .where(eq(channels.id, id));
    return result.rowCount !== null && result.rowCount > 0;
  }

  // ========== MESSAGE OPERATIONS ==========

  async createMessage(message: {
    departmentId: string;
    channelId: string;
    direction: 'IN' | 'OUT';
    contactPhone: string;
    status?: 'pendente' | 'enviada' | 'entregue' | 'lida' | 'falhou';
    content?: string | null;
    messageType?: string;
    templateName?: string | null;
    templateVariables?: any;
    metaMessageId?: string | null;
    metadata?: any;
    errorMessage?: string | null;
    errorCode?: string | null;
    costCents?: number;
    exchangeRateBRL?: string | null;
    sentAt?: Date | null;
    deliveredAt?: Date | null;
    readAt?: Date | null;
  }): Promise<CentralMessage> {
    // Normalize phone number before saving
    const normalizedMessage = {
      ...message,
      contactPhone: normalizePhoneNumber(message.contactPhone)
    };
    
    const [newMessage] = await db
      .insert(centralMessages)
      .values(normalizedMessage as any)
      .returning();
    return newMessage;
  }

  async getMessage(id: string): Promise<CentralMessage | undefined> {
    const [message] = await db
      .select()
      .from(centralMessages)
      .where(eq(centralMessages.id, id));
    return message || undefined;
  }

  async getMessagesByDepartment(departmentId: string, limit: number = 100): Promise<CentralMessage[]> {
    return await db
      .select()
      .from(centralMessages)
      .where(eq(centralMessages.departmentId, departmentId))
      .orderBy(desc(centralMessages.createdAt))
      .limit(limit);
  }

  async getMessagesByContact(contactPhone: string): Promise<CentralMessage[]> {
    // Normalize phone number before querying
    const normalizedPhone = normalizePhoneNumber(contactPhone);
    
    return await db
      .select()
      .from(centralMessages)
      .where(eq(centralMessages.contactPhone, normalizedPhone))
      .orderBy(desc(centralMessages.createdAt));
  }

  async getMessageByMetaId(metaMessageId: string): Promise<CentralMessage | undefined> {
    const [message] = await db
      .select()
      .from(centralMessages)
      .where(eq(centralMessages.metaMessageId, metaMessageId));
    return message || undefined;
  }

  async getMonthlySpendingByDepartment(
    departmentId: string,
    startDate: Date,
    endDate: Date
  ): Promise<number> {
    // Use DB aggregation for efficient monthly spending calculation
    // ONLY count DELIVERED messages (status='entregue') per Meta's billing model
    // CRITICAL: Also filter by costFinalizedAt IS NOT NULL to avoid counting non-finalized estimates
    const result = await db
      .select({ total: sql<number>`COALESCE(SUM(${centralMessages.costCents}), 0)` })
      .from(centralMessages)
      .where(
        and(
          eq(centralMessages.departmentId, departmentId),
          sql`${centralMessages.createdAt} >= ${startDate.toISOString()}`,
          sql`${centralMessages.createdAt} <= ${endDate.toISOString()}`,
          eq(centralMessages.status, 'entregue'), // Only count delivered messages
          eq(centralMessages.direction, 'OUT'), // Only outbound messages are charged
          isNotNull(centralMessages.costFinalizedAt) // Only finalized costs (prevents counting non-finalized estimates)
        )
      );

    return Number(result[0]?.total || 0);
  }

  async updateMessageStatus(
    id: string,
    status: CentralMessage['status'],
    metaMessageId?: string,
    statusTimestamp?: Date,
    errorMessage?: string,
    errorCode?: string
  ): Promise<CentralMessage | undefined> {
    const updateData: any = { status };
    
    if (metaMessageId) {
      updateData.metaMessageId = metaMessageId;
    }
    
    if (errorMessage) {
      updateData.errorMessage = errorMessage;
    }

    if (errorCode) {
      updateData.errorCode = errorCode;
    }

    // Use provided timestamp or current time
    const timestamp = statusTimestamp || new Date();

    // Set timestamps based on status
    if (status === 'enviada') {
      updateData.sentAt = timestamp;
    } else if (status === 'entregue') {
      updateData.deliveredAt = timestamp;
    } else if (status === 'lida') {
      updateData.readAt = timestamp;
    }

    const [updated] = await db
      .update(centralMessages)
      .set(updateData)
      .where(eq(centralMessages.id, id))
      .returning();
    
    return updated || undefined;
  }

  async getLastInboundTimestamp(
    departmentId: string,
    contactPhone: string
  ): Promise<Date | null> {
    // Normalize phone number before querying
    const normalizedPhone = normalizePhoneNumber(contactPhone);
    
    // Get the most recent inbound message from this contact
    const [lastMessage] = await db
      .select({ createdAt: centralMessages.createdAt })
      .from(centralMessages)
      .where(
        and(
          eq(centralMessages.departmentId, departmentId),
          eq(centralMessages.contactPhone, normalizedPhone),
          eq(centralMessages.direction, 'IN')
        )
      )
      .orderBy(desc(centralMessages.createdAt))
      .limit(1);

    return lastMessage ? lastMessage.createdAt : null;
  }

  async setMessagePricing(
    id: string,
    pricing: {
      costCents: number;
      isFreeMessage: number;
      templateCategory?: string | null;
      exchangeRateBRL?: string | null;
      costFinalizedAt?: Date;
    }
  ): Promise<{ success: boolean; message?: CentralMessage }> {
    // CRITICAL: Atomic update with idempotency guard
    // Only update if costFinalizedAt is NULL to prevent double-charging
    const [updated] = await db
      .update(centralMessages)
      .set(pricing)
      .where(
        and(
          eq(centralMessages.id, id),
          isNull(centralMessages.costFinalizedAt)
        )
      )
      .returning();
    
    return {
      success: !!updated,
      message: updated
    };
  }

  // ========== API LOGS OPERATIONS ==========

  async createApiLog(log: Omit<ApiLog, 'id' | 'createdAt'>): Promise<ApiLog> {
    const [newLog] = await db
      .insert(apiLogs)
      .values(log as any)
      .returning();
    return newLog;
  }

  async getApiLogsByDepartment(departmentId: string, limit: number = 100): Promise<ApiLog[]> {
    return await db
      .select()
      .from(apiLogs)
      .where(eq(apiLogs.departmentId, departmentId))
      .orderBy(desc(apiLogs.createdAt))
      .limit(limit);
  }

  // ========== WEBHOOKS OPERATIONS ==========

  async createWebhook(webhook: InsertWebhookConfig): Promise<WebhookConfig> {
    const [newWebhook] = await db
      .insert(webhooksConfig)
      .values(webhook)
      .returning();
    return newWebhook;
  }

  async getWebhooksByDepartment(departmentId: string): Promise<WebhookConfig[]> {
    return await db
      .select()
      .from(webhooksConfig)
      .where(eq(webhooksConfig.departmentId, departmentId));
  }

  async updateWebhook(id: string, updates: Partial<InsertWebhookConfig>): Promise<WebhookConfig | undefined> {
    const [updated] = await db
      .update(webhooksConfig)
      .set({
        ...updates,
        updatedAt: new Date(),
      })
      .where(eq(webhooksConfig.id, id))
      .returning();
    return updated || undefined;
  }

  async deleteWebhook(id: string): Promise<boolean> {
    const result = await db
      .delete(webhooksConfig)
      .where(eq(webhooksConfig.id, id));
    return result.rowCount !== null && result.rowCount > 0;
  }

  // ========== TEMPLATE OPERATIONS ==========

  async createTemplate(template: InsertMessageTemplate): Promise<MessageTemplate> {
    const [newTemplate] = await db
      .insert(messageTemplates)
      .values(template)
      .returning();
    return newTemplate;
  }

  async getTemplate(id: string): Promise<MessageTemplate | undefined> {
    const [template] = await db
      .select()
      .from(messageTemplates)
      .where(eq(messageTemplates.id, id));
    return template || undefined;
  }

  async getTemplatesByDepartment(departmentId: string): Promise<MessageTemplate[]> {
    return await db
      .select()
      .from(messageTemplates)
      .where(and(
        eq(messageTemplates.departmentId, departmentId),
        eq(messageTemplates.isActive, 1)
      ))
      .orderBy(desc(messageTemplates.createdAt));
  }

  async updateTemplate(id: string, updates: Partial<InsertMessageTemplate>): Promise<MessageTemplate | undefined> {
    const [updated] = await db
      .update(messageTemplates)
      .set({
        ...updates,
        updatedAt: new Date(),
      })
      .where(eq(messageTemplates.id, id))
      .returning();
    return updated || undefined;
  }

  async deleteTemplate(id: string): Promise<boolean> {
    const result = await db
      .delete(messageTemplates)
      .where(eq(messageTemplates.id, id));
    return result.rowCount !== null && result.rowCount > 0;
  }

  // ========== CONTACT OPERATIONS ==========

  async createContact(contact: InsertContact): Promise<Contact> {
    // Normalize phone number before saving
    const normalizedContact = {
      ...contact,
      phoneNumber: normalizePhoneNumber(contact.phoneNumber)
    };

    const [newContact] = await db
      .insert(contacts)
      .values(normalizedContact)
      .returning();
    return newContact;
  }

  async getContact(id: string): Promise<Contact | undefined> {
    const [contact] = await db
      .select()
      .from(contacts)
      .where(eq(contacts.id, id))
      .limit(1);
    return contact || undefined;
  }

  async getContactsByDepartment(departmentId: string): Promise<Contact[]> {
    return await db
      .select()
      .from(contacts)
      .where(and(
        eq(contacts.departmentId, departmentId),
        eq(contacts.isActive, 1)
      ))
      .orderBy(desc(contacts.name));
  }

  async updateContact(id: string, updates: Partial<InsertContact>): Promise<Contact | undefined> {
    // Normalize phone number if provided
    const normalizedUpdates = updates.phoneNumber 
      ? { ...updates, phoneNumber: normalizePhoneNumber(updates.phoneNumber) }
      : updates;

    const [updated] = await db
      .update(contacts)
      .set(normalizedUpdates)
      .where(eq(contacts.id, id))
      .returning();
    return updated || undefined;
  }

  async deleteContact(id: string): Promise<boolean> {
    const result = await db
      .delete(contacts)
      .where(eq(contacts.id, id));
    return result.rowCount !== null && result.rowCount > 0;
  }

  // ========== META GLOBAL CREDENTIALS OPERATIONS ==========

  /**
   * Get Meta credentials with masked secrets
   * Returns null if credentials don't exist
   */
  async getMetaCredentials(): Promise<MaskedMetaCredentials | null> {
    const [creds] = await db
      .select()
      .from(metaGlobalCredentials)
      .where(eq(metaGlobalCredentials.id, 'global'))
      .limit(1);

    if (!creds) {
      return null;
    }

    // Decrypt secrets to mask them (show last 4 chars)
    let appSecretMasked = '***';
    let webhookVerifyTokenMasked = '***';

    try {
      const appSecret = decrypt(creds.appSecretCipher, creds.appSecretIv);
      appSecretMasked = maskSecret(appSecret, 4);

      const webhookVerifyToken = decrypt(creds.webhookVerifyTokenCipher, creds.webhookVerifyTokenIv);
      webhookVerifyTokenMasked = maskSecret(webhookVerifyToken, 4);
    } catch (error) {
      console.error('[Storage] Failed to decrypt credentials for masking:', error);
    }

    return {
      id: creds.id,
      wabaId: creds.wabaId,
      appId: creds.appId,
      appSecretMasked,
      webhookCallbackUrl: creds.webhookCallbackUrl,
      webhookVerifyTokenMasked,
      apiVersion: creds.apiVersion,
      keyVersion: creds.keyVersion,
      lastRotatedAt: creds.lastRotatedAt,
      createdAt: creds.createdAt,
      updatedAt: creds.updatedAt,
    };
  }

  /**
   * Get decrypted secrets (appSecret, webhookVerifyToken)
   * Used internally for Meta API calls and webhook verification
   * NEVER expose this via API
   */
  async getMetaCredentialsDecrypted(): Promise<{ appSecret: string; webhookVerifyToken: string } | null> {
    const [creds] = await db
      .select()
      .from(metaGlobalCredentials)
      .where(eq(metaGlobalCredentials.id, 'global'))
      .limit(1);

    if (!creds) {
      return null;
    }

    try {
      const appSecret = decrypt(creds.appSecretCipher, creds.appSecretIv);
      const webhookVerifyToken = decrypt(creds.webhookVerifyTokenCipher, creds.webhookVerifyTokenIv);

      return { appSecret, webhookVerifyToken };
    } catch (error) {
      console.error('[Storage] Failed to decrypt credentials:', error);
      throw new Error('Failed to decrypt Meta credentials');
    }
  }

  /**
   * Create or update Meta credentials
   * Encrypts sensitive fields (appSecret, webhookVerifyToken) before storing
   * On update: only re-encrypts secrets if provided (prevents corruption)
   */
  async upsertMetaCredentials(credentials: InsertMetaCredentials): Promise<MaskedMetaCredentials> {
    // Check if credentials already exist
    const [existing] = await db
      .select()
      .from(metaGlobalCredentials)
      .where(eq(metaGlobalCredentials.id, 'global'))
      .limit(1);

    let result;

    if (existing) {
      // UPDATE MODE: Only re-encrypt secrets if provided
      const updateData: any = {
        wabaId: credentials.wabaId,
        appId: credentials.appId,
        webhookCallbackUrl: credentials.webhookCallbackUrl,
        apiVersion: credentials.apiVersion,
        updatedAt: new Date(),
      };

      // Only update appSecret if provided
      if (credentials.appSecret) {
        const appSecretEncrypted = encrypt(credentials.appSecret);
        updateData.appSecretCipher = appSecretEncrypted.ciphertext;
        updateData.appSecretIv = appSecretEncrypted.iv;
      }

      // Only update webhookVerifyToken if provided
      if (credentials.webhookVerifyToken) {
        const webhookVerifyTokenEncrypted = encrypt(credentials.webhookVerifyToken);
        updateData.webhookVerifyTokenCipher = webhookVerifyTokenEncrypted.ciphertext;
        updateData.webhookVerifyTokenIv = webhookVerifyTokenEncrypted.iv;
      }

      [result] = await db
        .update(metaGlobalCredentials)
        .set(updateData)
        .where(eq(metaGlobalCredentials.id, 'global'))
        .returning();
    } else {
      // INSERT MODE: Require both secrets on first creation
      if (!credentials.appSecret || !credentials.webhookVerifyToken) {
        throw new Error('appSecret and webhookVerifyToken are required for initial setup');
      }

      const appSecretEncrypted = encrypt(credentials.appSecret);
      const webhookVerifyTokenEncrypted = encrypt(credentials.webhookVerifyToken);

      [result] = await db
        .insert(metaGlobalCredentials)
        .values({
          id: 'global',
          wabaId: credentials.wabaId,
          appId: credentials.appId,
          appSecretCipher: appSecretEncrypted.ciphertext,
          appSecretIv: appSecretEncrypted.iv,
          webhookCallbackUrl: credentials.webhookCallbackUrl,
          webhookVerifyTokenCipher: webhookVerifyTokenEncrypted.ciphertext,
          webhookVerifyTokenIv: webhookVerifyTokenEncrypted.iv,
          apiVersion: credentials.apiVersion,
        })
        .returning();
    }

    // Decrypt for masking (showing last 4 chars)
    let appSecretMasked = '***';
    let webhookVerifyTokenMasked = '***';

    try {
      const appSecret = decrypt(result.appSecretCipher, result.appSecretIv);
      appSecretMasked = maskSecret(appSecret, 4);

      const webhookVerifyToken = decrypt(result.webhookVerifyTokenCipher, result.webhookVerifyTokenIv);
      webhookVerifyTokenMasked = maskSecret(webhookVerifyToken, 4);
    } catch (error) {
      console.error('[Storage] Failed to decrypt for masking:', error);
    }

    // Return masked version
    return {
      id: result.id,
      wabaId: result.wabaId,
      appId: result.appId,
      appSecretMasked,
      webhookCallbackUrl: result.webhookCallbackUrl,
      webhookVerifyTokenMasked,
      apiVersion: result.apiVersion,
      keyVersion: result.keyVersion,
      lastRotatedAt: result.lastRotatedAt,
      createdAt: result.createdAt,
      updatedAt: result.updatedAt,
    };
  }

  /**
   * Delete Meta credentials (admin only)
   */
  async deleteMetaCredentials(): Promise<boolean> {
    const result = await db
      .delete(metaGlobalCredentials)
      .where(eq(metaGlobalCredentials.id, 'global'));
    return result.rowCount !== null && result.rowCount > 0;
  }
}

// Export singleton instance
export const storage = new DatabaseStorage();
