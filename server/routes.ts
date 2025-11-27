import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { authenticate, authenticateAdmin, checkResourceOwnership } from "./middleware/auth";
import { requestLogger, auditLogger, errorHandler, notFoundHandler, Logger } from "./middleware/logger";
import { queueManager } from "./services/queue-manager";
import { metaWrapper } from "./services/meta-wrapper";
import { BudgetManager } from "./services/budget-manager";
import { PricingEngine } from "./services/pricing";
import { getUSDtoBRL } from "./services/exchange-rate";
import { 
  insertDepartmentSchema, 
  insertChannelSchema, 
  insertMessageSchema,
  insertWebhookConfigSchema,
  insertMessageTemplateSchema,
  insertMetaCredentialsSchema,
  insertContactSchema,
  type SendMessageRequest,
  type SendMessageResponse,
} from "@shared/schema";
import { z } from "zod";

/**
 * Map Meta API status (English) to Portuguese BR
 */
function mapMetaStatusToPTBR(metaStatus: string): 'pendente' | 'enviada' | 'entregue' | 'lida' | 'falhou' {
  const statusMap: Record<string, 'pendente' | 'enviada' | 'entregue' | 'lida' | 'falhou'> = {
    'queued': 'pendente',
    'sent': 'enviada',
    'delivered': 'entregue',
    'read': 'lida',
    'failed': 'falhou',
    // Meta API sometimes uses these:
    'pending': 'pendente',
    'error': 'falhou',
  };
  
  return statusMap[metaStatus.toLowerCase()] || 'falhou';
}

export async function registerRoutes(app: Express): Promise<Server> {
  
  // Initialize budget manager and pricing engine
  const budgetManager = new BudgetManager(storage);
  const pricingEngine = new PricingEngine(storage);
  
  // Apply global middleware
  app.use(requestLogger);

  // ========== HEALTH CHECK ==========
  app.get('/health', (req, res) => {
    res.json({ 
      status: 'ok', 
      service: 'NexusCore Enterprise Gateway',
      timestamp: new Date().toISOString(),
    });
  });

  // ========== ADMIN ENDPOINTS (Super Admin) ==========
  
  /**
   * POST /api/v1/admin/departments
   * Create a new department with auto-generated API key
   * Requires admin authentication
   */
  app.post('/api/v1/admin/departments', authenticateAdmin, async (req, res, next) => {
    try {
      const validation = insertDepartmentSchema.safeParse(req.body);
      
      if (!validation.success) {
        return res.status(400).json({
          success: false,
          error: 'Falha na validação',
          details: validation.error.errors,
        });
      }

      const department = await storage.createDepartment(validation.data);
      
      Logger.info(`Department created: ${department.name} (${department.id})`);

      res.status(201).json({
        success: true,
        data: department,
        message: 'Departamento criado com sucesso. Guarde a chave API com segurança - ela não será exibida novamente!',
      });

    } catch (error) {
      next(error);
    }
  });

  /**
   * GET /api/v1/admin/departments
   * List all departments
   */
  app.get('/api/v1/admin/departments', authenticateAdmin, async (req, res, next) => {
    try {
      const departments = await storage.listDepartments();
      
      res.json({
        success: true,
        data: departments,
        count: departments.length,
      });

    } catch (error) {
      next(error);
    }
  });

  /**
   * GET /api/v1/admin/departments/:id
   * Get department details
   */
  app.get('/api/v1/admin/departments/:id', authenticateAdmin, async (req, res, next) => {
    try {
      const department = await storage.getDepartment(req.params.id);
      
      if (!department) {
        return res.status(404).json({
          success: false,
          error: 'Departamento não encontrado',
        });
      }

      res.json({
        success: true,
        data: department,
      });

    } catch (error) {
      next(error);
    }
  });

  /**
   * PATCH /api/v1/admin/departments/:id
   * Update department (e.g., change budget limit, deactivate)
   */
  app.patch('/api/v1/admin/departments/:id', authenticateAdmin, async (req, res, next) => {
    try {
      const updates = insertDepartmentSchema.partial().parse(req.body);
      const updated = await storage.updateDepartment(req.params.id, updates);
      
      if (!updated) {
        return res.status(404).json({
          success: false,
          error: 'Departamento não encontrado',
        });
      }

      Logger.info(`Department updated: ${updated.name} (${updated.id})`);

      res.json({
        success: true,
        data: updated,
      });

    } catch (error) {
      next(error);
    }
  });

  /**
   * DELETE /api/v1/admin/departments/:id
   * Delete department (cascades to channels, messages, etc.)
   */
  app.delete('/api/v1/admin/departments/:id', authenticateAdmin, async (req, res, next) => {
    try {
      const deleted = await storage.deleteDepartment(req.params.id);
      
      if (!deleted) {
        return res.status(404).json({
          success: false,
          error: 'Departamento não encontrado',
        });
      }

      Logger.info(`Department deleted: ${req.params.id}`);

      res.json({
        success: true,
        message: 'Departamento excluído com sucesso',
      });

    } catch (error) {
      next(error);
    }
  });

  // ========== ADMIN CHANNEL ENDPOINTS ==========
  
  /**
   * GET /api/v1/admin/channels
   * List all channels across all departments (admin only)
   */
  app.get('/api/v1/admin/channels', authenticateAdmin, async (req, res, next) => {
    try {
      const channels = await storage.getAllChannels();
      
      res.json({
        success: true,
        data: channels,
        count: channels.length,
      });

    } catch (error) {
      next(error);
    }
  });

  /**
   * POST /api/v1/admin/channels
   * Create a new WhatsApp channel for any department (admin only)
   */
  app.post('/api/v1/admin/channels', authenticateAdmin, async (req, res, next) => {
    try {
      const validation = insertChannelSchema.safeParse(req.body);

      if (!validation.success) {
        return res.status(400).json({
          success: false,
          error: 'Falha na validação',
          details: validation.error.errors,
        });
      }

      const channel = await storage.createChannel(validation.data);
      
      Logger.info(`Channel created (admin): ${channel.phoneNumber} for department ${validation.data.departmentId}`);

      res.status(201).json({
        success: true,
        data: channel,
      });

    } catch (error) {
      next(error);
    }
  });

  /**
   * PATCH /api/v1/admin/channels/:id
   * Update any channel (admin only)
   */
  app.patch('/api/v1/admin/channels/:id', authenticateAdmin, async (req, res, next) => {
    try {
      const validation = insertChannelSchema.partial().safeParse(req.body);

      if (!validation.success) {
        return res.status(400).json({
          success: false,
          error: 'Falha na validação',
          details: validation.error.errors,
        });
      }

      const updated = await storage.updateChannel(req.params.id, validation.data);
      
      if (!updated) {
        return res.status(404).json({
          success: false,
          error: 'Canal não encontrado',
        });
      }

      Logger.info(`Channel updated (admin): ${updated.phoneNumber}`);

      res.json({
        success: true,
        data: updated,
      });

    } catch (error) {
      next(error);
    }
  });

  /**
   * DELETE /api/v1/admin/channels/:id
   * Delete any channel (admin only)
   */
  app.delete('/api/v1/admin/channels/:id', authenticateAdmin, async (req, res, next) => {
    try {
      const deleted = await storage.deleteChannel(req.params.id);
      
      if (!deleted) {
        return res.status(404).json({
          success: false,
          error: 'Canal não encontrado',
        });
      }

      Logger.info(`Channel deleted (admin): ${req.params.id}`);

      res.json({
        success: true,
        message: 'Canal excluído com sucesso',
      });

    } catch (error) {
      next(error);
    }
  });

  // ========== ADMIN META GLOBAL CREDENTIALS ENDPOINTS ==========

  /**
   * GET /api/v1/admin/meta-credentials
   * Get Meta global credentials (masked secrets)
   */
  app.get('/api/v1/admin/meta-credentials', authenticateAdmin, async (req, res, next) => {
    try {
      const credentials = await storage.getMetaCredentials();
      
      res.json({
        success: true,
        data: credentials,
      });

    } catch (error) {
      next(error);
    }
  });

  /**
   * PUT /api/v1/admin/meta-credentials
   * Create or update Meta global credentials
   * Encrypts sensitive fields before storage
   */
  app.put('/api/v1/admin/meta-credentials', authenticateAdmin, async (req, res, next) => {
    try {
      const validation = insertMetaCredentialsSchema.safeParse(req.body);

      if (!validation.success) {
        return res.status(400).json({
          success: false,
          error: 'Falha na validação',
          details: validation.error.errors,
        });
      }

      const credentials = await storage.upsertMetaCredentials(validation.data);
      
      Logger.info('[Admin] Meta global credentials updated (secrets encrypted)');

      res.json({
        success: true,
        data: credentials,
      });

    } catch (error) {
      next(error);
    }
  });

  /**
   * DELETE /api/v1/admin/meta-credentials
   * Delete Meta global credentials (admin only)
   */
  app.delete('/api/v1/admin/meta-credentials', authenticateAdmin, async (req, res, next) => {
    try {
      const deleted = await storage.deleteMetaCredentials();
      
      if (!deleted) {
        return res.status(404).json({
          success: false,
          error: 'Credenciais Meta não encontradas',
        });
      }

      Logger.info('[Admin] Meta global credentials deleted');

      res.json({
        success: true,
        message: 'Credenciais Meta excluídas com sucesso',
      });

    } catch (error) {
      next(error);
    }
  });

  /**
   * POST /api/v1/admin/test-send-message
   * Test sending a real message via Meta API using configured credentials
   * Requires admin authentication
   */
  app.post('/api/v1/admin/test-send-message', authenticateAdmin, async (req, res, next) => {
    try {
      const { channelId, to, type, content, templateName, templateVariables, templateLanguage } = req.body;

      // Validate required fields
      if (!channelId || !to || !type) {
        return res.status(400).json({
          success: false,
          error: 'Campos obrigatórios ausentes: channelId, to, type',
        });
      }

      // Get Meta credentials (decrypted)
      const credentials = await storage.getMetaCredentialsDecrypted();
      if (!credentials) {
        return res.status(404).json({
          success: false,
          error: 'Credenciais Meta não configuradas. Por favor, configure-as primeiro nas Configurações do Administrador.',
        });
      }

      // Get channel info (includes phoneNumberId and apiKey)
      const channel = await storage.getChannel(channelId);
      if (!channel) {
        return res.status(404).json({
          success: false,
          error: `Channel not found: ${channelId}`,
        });
      }

      // Build message request
      const messageRequest: SendMessageRequest & { templateLanguage?: string } = {
        to,
        type: type as any,
        content,
        templateName,
        templateVariables,
        templateLanguage,
      };

      Logger.info(`[Admin Test] Sending ${type} message to ${to} via channel ${channel.phoneNumber}`);

      // Send message via Meta API
      const wamid = await metaWrapper.sendMessage(
        channel.metaPhoneId,
        channel.metaToken,
        messageRequest
      );

      Logger.info(`[Admin Test] Message sent successfully. WAMID: ${wamid}`);

      res.json({
        success: true,
        message: 'Mensagem de teste enviada com sucesso',
        data: {
          wamid,
          channel: channel.phoneNumber,
          to,
          type,
        },
      });

    } catch (error) {
      Logger.error('[Admin Test] Error sending test message:', error);
      next(error);
    }
  });

  /**
   * POST /api/v1/admin/test-webhook
   * Test webhook payload processing (simulates receiving a webhook from Meta)
   * Requires admin authentication
   */
  app.post('/api/v1/admin/test-webhook', authenticateAdmin, async (req, res, next) => {
    try {
      const payload = req.body;

      // Get Meta credentials for signature verification
      const credentials = await storage.getMetaCredentialsDecrypted();
      if (!credentials) {
        return res.status(404).json({
          success: false,
          error: 'Credenciais Meta não configuradas. Por favor, configure-as primeiro nas Configurações do Administrador.',
        });
      }

      Logger.info('[Admin Test] Processing test webhook payload');

      // Parse webhook event
      const parsedEvent = metaWrapper.parseWebhookEvent(payload);

      if (!parsedEvent) {
        return res.status(400).json({
          success: false,
          error: 'Falha ao processar payload do webhook. Formato inválido ou tipo de evento não suportado.',
          payload,
        });
      }

      Logger.info(`[Admin Test] Webhook parsed successfully. Type: ${parsedEvent.type}`);

      // Return parsed result with detailed info
      res.json({
        success: true,
        message: `Webhook processed successfully. Event type: ${parsedEvent.type}`,
        data: {
          eventType: parsedEvent.type,
          messageId: parsedEvent.messageId,
          timestamp: parsedEvent.timestamp,
          status: parsedEvent.status,
          from: parsedEvent.from,
          phoneNumberId: parsedEvent.phoneNumberId,
          messageType: parsedEvent.messageType,
          content: parsedEvent.content,
          metadata: parsedEvent.metadata,
          errorMessage: parsedEvent.errorMessage,
          errorCode: parsedEvent.errorCode,
        },
      });

    } catch (error) {
      Logger.error('[Admin Test] Error processing test webhook:', error);
      next(error);
    }
  });

  // ========== CHANNEL ENDPOINTS (Department-scoped) ==========

  /**
   * POST /api/v1/channels
   * Create a new WhatsApp channel for authenticated department
   */
  app.post('/api/v1/channels', authenticate, auditLogger, async (req, res, next) => {
    try {
      const validation = insertChannelSchema.safeParse({
        ...req.body,
        departmentId: req.departmentId, // Inject from auth
      });

      if (!validation.success) {
        return res.status(400).json({
          success: false,
          error: 'Falha na validação',
          details: validation.error.errors,
        });
      }

      const channel = await storage.createChannel(validation.data);
      
      Logger.info(`Channel created: ${channel.phoneNumber}`, req.departmentId);

      res.status(201).json({
        success: true,
        data: channel,
      });

    } catch (error) {
      next(error);
    }
  });

  /**
   * GET /api/v1/channels
   * List all channels for authenticated department
   */
  app.get('/api/v1/channels', authenticate, async (req, res, next) => {
    try {
      const channels = await storage.getChannelsByDepartment(req.departmentId!);
      
      res.json({
        success: true,
        data: channels,
        count: channels.length,
      });

    } catch (error) {
      next(error);
    }
  });

  /**
   * GET /api/v1/channels/:id
   * Get specific channel (must belong to department)
   */
  app.get('/api/v1/channels/:id', authenticate, checkResourceOwnership('channel'), async (req, res, next) => {
    try {
      const channel = await storage.getChannel(req.params.id);
      
      res.json({
        success: true,
        data: channel,
      });

    } catch (error) {
      next(error);
    }
  });

  /**
   * PATCH /api/v1/channels/:id
   * Update channel configuration
   */
  app.patch('/api/v1/channels/:id', authenticate, checkResourceOwnership('channel'), auditLogger, async (req, res, next) => {
    try {
      const updates = insertChannelSchema.partial().omit({ departmentId: true }).parse(req.body);
      const updated = await storage.updateChannel(req.params.id, updates);
      
      if (!updated) {
        return res.status(404).json({
          success: false,
          error: 'Canal não encontrado',
        });
      }

      Logger.info(`Channel updated: ${updated.phoneNumber}`, req.departmentId);

      res.json({
        success: true,
        data: updated,
      });

    } catch (error) {
      next(error);
    }
  });

  /**
   * DELETE /api/v1/channels/:id
   * Delete channel
   */
  app.delete('/api/v1/channels/:id', authenticate, checkResourceOwnership('channel'), auditLogger, async (req, res, next) => {
    try {
      const deleted = await storage.deleteChannel(req.params.id);
      
      if (!deleted) {
        return res.status(404).json({
          success: false,
          error: 'Canal não encontrado',
        });
      }

      Logger.info(`Channel deleted: ${req.params.id}`, req.departmentId);

      res.json({
        success: true,
        message: 'Canal excluído com sucesso',
      });

    } catch (error) {
      next(error);
    }
  });

  // ========== MESSAGE SENDING ENDPOINT (The Core Feature!) ==========

  /**
   * POST /api/v1/send
   * Send a WhatsApp message via the department's channel
   * This is the main endpoint client systems will call
   */
  app.post('/api/v1/send', authenticate, auditLogger, async (req, res, next) => {
    try {
      const validation = insertMessageSchema.safeParse(req.body);

      if (!validation.success) {
        return res.status(400).json({
          success: false,
          error: 'Falha na validação',
          details: validation.error.errors,
        });
      }

      const messageData = validation.data as SendMessageRequest;
      const departmentId = req.departmentId!;
      const department = req.department!;
      const requestedChannelId = req.body.channelId as string | undefined;

      // If sending a template, fetch template details to get language and category
      let templateLanguage = 'pt_BR'; // default
      let templateCategory: string | null = null; // MARKETING, UTILITY, AUTHENTICATION
      
      if (messageData.type === 'template' && messageData.templateName) {
        const templates = await storage.getTemplatesByDepartment(departmentId);
        const template = templates.find(t => t.templateCode === messageData.templateName);
        
        if (!template) {
          return res.status(400).json({
            success: false,
            error: `Template '${messageData.templateName}' not found in your department`,
            code: 'TEMPLATE_NOT_FOUND',
          });
        }
        
        if (template.isActive !== 1) {
          return res.status(400).json({
            success: false,
            error: `Template '${messageData.templateName}' is not active`,
            code: 'TEMPLATE_INACTIVE',
          });
        }
        
        // Validate template variables count
        const providedVariableCount = messageData.templateVariables?.length || 0;
        if (template.variableCount !== providedVariableCount) {
          return res.status(400).json({
            success: false,
            error: `Template '${messageData.templateName}' requires ${template.variableCount} variables, but ${providedVariableCount} were provided`,
            code: 'TEMPLATE_VARIABLE_COUNT_MISMATCH',
          });
        }
        
        templateLanguage = template.language;
        templateCategory = template.category; // Capture category for pricing
      }

      // CRITICAL: Validate free-form messages (non-template) are only sent within CSW
      // Per Meta policy, free-form messages outside 24h CSW must use templates
      if (!messageData.templateName && messageData.type === 'text') {
        Logger.info(
          `Validating CSW for free-form message to ${messageData.to}`,
          departmentId
        );
        
        const isWithinCSW = await pricingEngine.calculateMessageCost(
          'OUT',
          null, // SERVICE/free-form
          departmentId,
          messageData.to,
          new Date() // Current time for send-time check
        );
        
        Logger.info(
          `CSW validation result: isFree=${isWithinCSW.isFreeMessage}, cost=${isWithinCSW.costCents}`,
          departmentId
        );
        
        if (!isWithinCSW.isFreeMessage) {
          Logger.warn(
            `Free-form message blocked outside CSW for ${messageData.to}`,
            departmentId
          );
          
          return res.status(400).json({
            success: false,
            error: 'Mensagens de texto livre só podem ser enviadas dentro da janela de atendimento de 24 horas. Por favor, use um template para este contato.',
            code: 'FREE_FORM_OUTSIDE_CSW',
          });
        }
        
        Logger.info(
          `Free-form message allowed within CSW for ${messageData.to}`,
          departmentId
        );
      }

      // Get channel - either the requested one or the first active one
      let channel;
      if (requestedChannelId) {
        channel = await storage.getChannel(requestedChannelId);
        if (!channel || channel.departmentId !== departmentId) {
          return res.status(400).json({
            success: false,
            error: 'Canal não encontrado ou não pertence a este departamento',
            code: 'INVALID_CHANNEL',
          });
        }
        if (channel.isActive !== 1) {
          return res.status(400).json({
            success: false,
            error: 'O canal selecionado não está ativo',
            code: 'CHANNEL_INACTIVE',
          });
        }
      } else {
        channel = await storage.getActiveChannelForDepartment(departmentId);
      }
      
      if (!channel) {
        return res.status(400).json({
          success: false,
          error: 'Nenhum canal ativo configurado para este departamento',
          code: 'NO_ACTIVE_CHANNEL',
        });
      }

      // Estimate message cost for budget checking
      // NOTE: This is an estimate. Actual cost is finalized at delivery time.
      const estimatedCost = await budgetManager.estimateMessageCost(
        templateCategory,
        departmentId,
        messageData.to
      );

      // Get current USD->BRL exchange rate for audit trail
      const currentExchangeRate = await getUSDtoBRL();

      // Check budget before processing message
      const budgetCheck = await budgetManager.checkBudget(departmentId, estimatedCost);
      
      if (!budgetCheck.allowed) {
        Logger.warn(
          `Message blocked due to budget limit: ${budgetCheck.reason}`,
          departmentId
        );
        
        return res.status(402).json({
          success: false,
          error: budgetCheck.reason,
          code: 'BUDGET_EXCEEDED',
          budget: {
            currentSpending: budgetCheck.currentSpending / 100, // convert to BRL
            limit: budgetCheck.limit / 100,
            remaining: budgetCheck.remaining / 100,
          },
        });
      }

      // Create message record in database (status: queued)
      // CRITICAL: costCents is NULL here - will be finalized at delivery time in webhook
      const message = await storage.createMessage({
        channelId: channel.id,
        departmentId: departmentId,
        contactPhone: messageData.to,
        direction: 'OUT',
        status: 'pendente',
        content: messageData.content || null,
        messageType: messageData.type,
        templateName: messageData.templateName || null,
        templateCategory: templateCategory, // Capture category snapshot for pricing
        templateVariables: messageData.templateVariables as any,
        isFreeMessage: 0, // Will be updated at delivery if message is in CSW
        metadata: {
          ...(messageData.metadata as any || {}),
          estimatedCostCents: estimatedCost, // Store estimate in metadata for reference
        },
        costCents: null, // NULL until finalized on delivery
        exchangeRateBRL: currentExchangeRate.toFixed(4), // USD->BRL rate for audit
        metaMessageId: null,
        errorMessage: null,
        sentAt: null,
        deliveredAt: null,
        readAt: null,
      });

      Logger.info(
        `Message queued: ${message.id} to ${messageData.to}`,
        departmentId
      );

      // Enqueue message for async processing
      // Include template language in metadata for worker to use
      const messageDataWithLanguage = {
        ...messageData,
        templateLanguage, // Pass language to worker
      };
      
      await queueManager.enqueueMessage(
        departmentId,
        department.name,
        channel.id,
        messageDataWithLanguage,
        message.id
      );

      // Return success response immediately (message will be sent async)
      const response: SendMessageResponse = {
        success: true,
        messageId: message.id,
        status: 'pendente',
      };

      res.status(202).json(response); // 202 Accepted

    } catch (error) {
      next(error);
    }
  });

  /**
   * GET /api/v1/budget
   * Get budget summary for authenticated department
   */
  app.get('/api/v1/budget', authenticate, async (req, res, next) => {
    try {
      const summary = await budgetManager.getBudgetSummary(req.departmentId!);
      
      res.json({
        success: true,
        data: {
          limitBRL: summary.limitCents / 100,
          spentBRL: summary.spentCents / 100,
          remainingBRL: summary.remainingCents / 100,
          percentageUsed: Math.round(summary.percentageUsed * 100) / 100,
          isBlocked: summary.isBlocked,
        },
      });

    } catch (error) {
      next(error);
    }
  });

  /**
   * GET /api/v1/messages
   * Get message history for authenticated department
   */
  app.get('/api/v1/messages', authenticate, async (req, res, next) => {
    try {
      const limit = parseInt(req.query.limit as string) || 100;
      const messages = await storage.getMessagesByDepartment(req.departmentId!, limit);
      
      res.json({
        success: true,
        data: messages,
        count: messages.length,
      });

    } catch (error) {
      next(error);
    }
  });

  /**
   * GET /api/v1/messages/:id
   * Get specific message details
   */
  app.get('/api/v1/messages/:id', authenticate, checkResourceOwnership('message'), async (req, res, next) => {
    try {
      const message = await storage.getMessage(req.params.id);
      
      res.json({
        success: true,
        data: message,
      });

    } catch (error) {
      next(error);
    }
  });

  // ========== WEBHOOKS CONFIGURATION ==========

  /**
   * POST /api/v1/webhooks
   * Configure callback URL for status updates
   */
  app.post('/api/v1/webhooks', authenticate, auditLogger, async (req, res, next) => {
    try {
      const validation = insertWebhookConfigSchema.safeParse({
        ...req.body,
        departmentId: req.departmentId,
      });

      if (!validation.success) {
        return res.status(400).json({
          success: false,
          error: 'Falha na validação',
          details: validation.error.errors,
        });
      }

      const webhook = await storage.createWebhook(validation.data);
      
      Logger.info(`Webhook configured: ${webhook.callbackUrl}`, req.departmentId);

      res.status(201).json({
        success: true,
        data: webhook,
      });

    } catch (error) {
      next(error);
    }
  });

  /**
   * GET /api/v1/webhooks
   * List webhooks for department
   */
  app.get('/api/v1/webhooks', authenticate, async (req, res, next) => {
    try {
      const webhooks = await storage.getWebhooksByDepartment(req.departmentId!);
      
      res.json({
        success: true,
        data: webhooks,
        count: webhooks.length,
      });

    } catch (error) {
      next(error);
    }
  });

  // ========== TEMPLATES ENDPOINTS ==========

  /**
   * POST /api/v1/templates
   * Create a new message template
   */
  app.post('/api/v1/templates', authenticate, auditLogger, async (req, res, next) => {
    try {
      const validation = insertMessageTemplateSchema.safeParse({
        ...req.body,
        departmentId: req.departmentId,
      });

      if (!validation.success) {
        return res.status(400).json({
          success: false,
          error: 'Falha na validação',
          details: validation.error.errors,
        });
      }

      const template = await storage.createTemplate(validation.data);
      
      Logger.info(`Template created: ${template.name}`, req.departmentId);

      res.status(201).json({
        success: true,
        data: template,
      });

    } catch (error) {
      next(error);
    }
  });

  /**
   * GET /api/v1/templates
   * List templates for authenticated department
   */
  app.get('/api/v1/templates', authenticate, async (req, res, next) => {
    try {
      const templates = await storage.getTemplatesByDepartment(req.departmentId!);
      
      res.json({
        success: true,
        data: templates,
        count: templates.length,
      });

    } catch (error) {
      next(error);
    }
  });

  /**
   * POST /api/v1/templates/sync
   * Sync templates from Meta WhatsApp Business API
   * Requires channelId to get WABA ID and access token
   */
  app.post('/api/v1/templates/sync', authenticate, auditLogger, async (req, res, next) => {
    try {
      const { channelId } = req.body;

      if (!channelId) {
        return res.status(400).json({
          success: false,
          error: 'ID do canal é obrigatório',
        });
      }

      // Get channel with Meta credentials
      const channel = await storage.getChannel(channelId);
      
      if (!channel) {
        return res.status(404).json({
          success: false,
          error: 'Canal não encontrado',
        });
      }

      // Verify ownership
      if (channel.departmentId !== req.departmentId) {
        return res.status(403).json({
          success: false,
          error: 'Acesso negado',
        });
      }

      if (!channel.metaWabaId) {
        return res.status(400).json({
          success: false,
          error: 'O canal não tem ID WABA configurado. Por favor, atualize o canal com seu ID de conta WhatsApp Business.',
        });
      }

      // Fetch templates from Meta
      const metaTemplates = await metaWrapper.fetchTemplates(channel.metaWabaId, channel.metaToken);

      // Get existing templates to avoid duplicates
      const existingTemplates = await storage.getTemplatesByDepartment(req.departmentId!);
      const existingCodes = new Set(existingTemplates.map(t => t.templateCode));

      // Create new templates
      const created: any[] = [];
      const skipped: string[] = [];

      for (const mt of metaTemplates) {
        if (existingCodes.has(mt.name)) {
          skipped.push(mt.name);
          continue;
        }

        const template = await storage.createTemplate({
          departmentId: req.departmentId!,
          name: mt.name,
          templateCode: mt.name,
          category: mt.category as 'UTILITY' | 'MARKETING' | 'AUTHENTICATION',
          language: mt.language,
          content: mt.content,
          variableCount: mt.variableCount,
        });

        created.push(template);
      }

      Logger.info(`Templates synced from Meta: ${created.length} created, ${skipped.length} skipped`, req.departmentId);

      res.json({
        success: true,
        data: {
          fetched: metaTemplates.length,
          created: created.length,
          skipped: skipped.length,
          skippedNames: skipped,
          templates: created,
        },
        message: `Synced ${created.length} new templates from Meta. ${skipped.length} already existed.`,
      });

    } catch (error: any) {
      console.error('[Templates] Sync error:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Falha ao sincronizar templates do Meta',
      });
    }
  });

  /**
   * GET /api/v1/templates/:id
   * Get specific template details
   */
  app.get('/api/v1/templates/:id', authenticate, async (req, res, next) => {
    try {
      const template = await storage.getTemplate(req.params.id);
      
      if (!template) {
        return res.status(404).json({
          success: false,
          error: 'Template não encontrado',
        });
      }

      // Verify ownership
      if (template.departmentId !== req.departmentId) {
        return res.status(403).json({
          success: false,
          error: 'Acesso negado',
        });
      }

      res.json({
        success: true,
        data: template,
      });

    } catch (error) {
      next(error);
    }
  });

  /**
   * PATCH /api/v1/templates/:id
   * Update template
   */
  app.patch('/api/v1/templates/:id', authenticate, auditLogger, async (req, res, next) => {
    try {
      const template = await storage.getTemplate(req.params.id);
      
      if (!template || template.departmentId !== req.departmentId) {
        return res.status(404).json({
          success: false,
          error: 'Template não encontrado',
        });
      }

      const updates = insertMessageTemplateSchema.partial().parse(req.body);
      const updated = await storage.updateTemplate(req.params.id, updates);

      Logger.info(`Template updated: ${req.params.id}`, req.departmentId);

      res.json({
        success: true,
        data: updated,
      });

    } catch (error) {
      next(error);
    }
  });

  /**
   * DELETE /api/v1/templates/:id
   * Delete template
   */
  app.delete('/api/v1/templates/:id', authenticate, auditLogger, async (req, res, next) => {
    try {
      const template = await storage.getTemplate(req.params.id);
      
      if (!template || template.departmentId !== req.departmentId) {
        return res.status(404).json({
          success: false,
          error: 'Template não encontrado',
        });
      }

      await storage.deleteTemplate(req.params.id);

      Logger.info(`Template deleted: ${req.params.id}`, req.departmentId);

      res.json({
        success: true,
        message: 'Template excluído com sucesso',
      });

    } catch (error) {
      next(error);
    }
  });

  // ========== CONTACT ENDPOINTS ==========

  /**
   * POST /api/v1/contacts
   * Create a new contact for the authenticated department
   */
  app.post('/api/v1/contacts', authenticate, auditLogger, async (req, res, next) => {
    try {
      const validation = insertContactSchema.safeParse({
        ...req.body,
        departmentId: req.departmentId,
      });

      if (!validation.success) {
        return res.status(400).json({
          success: false,
          error: 'Falha na validação',
          details: validation.error.errors,
        });
      }

      const contact = await storage.createContact(validation.data);
      
      Logger.info(`Contact created: ${contact.name} (${contact.phoneNumber})`, req.departmentId);

      res.status(201).json({
        success: true,
        data: contact,
      });

    } catch (error) {
      next(error);
    }
  });

  /**
   * GET /api/v1/contacts
   * List all contacts for the authenticated department
   */
  app.get('/api/v1/contacts', authenticate, async (req, res, next) => {
    try {
      const contacts = await storage.getContactsByDepartment(req.departmentId!);
      
      res.json({
        success: true,
        data: contacts,
      });

    } catch (error) {
      next(error);
    }
  });

  /**
   * GET /api/v1/contacts/:id
   * Get specific contact details
   */
  app.get('/api/v1/contacts/:id', authenticate, async (req, res, next) => {
    try {
      const contact = await storage.getContact(req.params.id);
      
      if (!contact || contact.departmentId !== req.departmentId) {
        return res.status(404).json({
          success: false,
          error: 'Contato não encontrado',
        });
      }

      res.json({
        success: true,
        data: contact,
      });

    } catch (error) {
      next(error);
    }
  });

  /**
   * PATCH /api/v1/contacts/:id
   * Update a contact
   */
  app.patch('/api/v1/contacts/:id', authenticate, auditLogger, async (req, res, next) => {
    try {
      const contact = await storage.getContact(req.params.id);
      
      if (!contact || contact.departmentId !== req.departmentId) {
        return res.status(404).json({
          success: false,
          error: 'Contato não encontrado',
        });
      }

      const validation = insertContactSchema.partial().safeParse(req.body);

      if (!validation.success) {
        return res.status(400).json({
          success: false,
          error: 'Falha na validação',
          details: validation.error.errors,
        });
      }

      const updated = await storage.updateContact(req.params.id, validation.data);

      Logger.info(`Contact updated: ${req.params.id}`, req.departmentId);

      res.json({
        success: true,
        data: updated,
      });

    } catch (error) {
      next(error);
    }
  });

  /**
   * DELETE /api/v1/contacts/:id
   * Delete a contact
   */
  app.delete('/api/v1/contacts/:id', authenticate, auditLogger, async (req, res, next) => {
    try {
      const contact = await storage.getContact(req.params.id);
      
      if (!contact || contact.departmentId !== req.departmentId) {
        return res.status(404).json({
          success: false,
          error: 'Contato não encontrado',
        });
      }

      await storage.deleteContact(req.params.id);

      Logger.info(`Contact deleted: ${req.params.id}`, req.departmentId);

      res.json({
        success: true,
        message: 'Contato excluído com sucesso',
      });

    } catch (error) {
      next(error);
    }
  });

  // ========== META WEBHOOK RECEIVER ==========

  /**
   * GET /api/v1/webhooks/meta
   * Webhook verification from Meta (required for setup)
   */
  app.get('/api/v1/webhooks/meta', (req, res) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    const verifyToken = process.env.META_WEBHOOK_VERIFY_TOKEN || 'nexuscore_webhook_verify';

    if (mode === 'subscribe' && token === verifyToken) {
      console.log('[Webhook] Meta webhook verified');
      res.status(200).send(challenge);
    } else {
      console.warn('[Webhook] Meta webhook verification failed');
      res.sendStatus(403);
    }
  });

  /**
   * POST /api/v1/webhooks/meta
   * Receive messages and status updates from Meta WhatsApp Business API
   * Validates signature, processes events, forwards to department callbacks
   */
  app.post('/api/v1/webhooks/meta', async (req, res, next) => {
    try {
      // CRITICAL: Verify signature BEFORE processing or responding
      const signature = req.headers['x-hub-signature-256'] as string;
      const rawBody = (req as any).rawBody ? (req as any).rawBody.toString() : JSON.stringify(req.body);

      // Verify webhook signature (REQUIRED for security)
      const appSecret = process.env.META_APP_SECRET;
      if (!appSecret) {
        Logger.error('META_APP_SECRET not configured - cannot verify webhooks');
        return res.sendStatus(500);
      }

      if (!signature) {
        Logger.warn('Webhook received without signature');
        return res.sendStatus(403);
      }

      const isValid = metaWrapper.verifyWebhookSignature(rawBody, signature, appSecret);
      if (!isValid) {
        Logger.warn('Invalid webhook signature from Meta');
        return res.sendStatus(403);
      }

      // Parse the webhook event
      const webhookEvent = metaWrapper.parseWebhookEvent(req.body);
      
      if (!webhookEvent) {
        Logger.warn('Could not parse webhook event from Meta');
        return res.sendStatus(400);
      }

      console.log('[Webhook] Event received:', webhookEvent.type, webhookEvent);

      // Handle incoming messages
      if (webhookEvent.type === 'message') {
        // Find the channel by Meta Phone Number ID
        const channel = await storage.getChannelByMetaPhoneNumberId(webhookEvent.phoneNumberId || '');
        
        if (!channel) {
          Logger.warn(`Channel not found for phone number ID: ${webhookEvent.phoneNumberId}`);
          // Return 200 anyway - Meta doesn't need to know about our internal state
          return res.sendStatus(200);
        }

        // Create inbound message record
        // NOTE: Inbound messages are always FREE (costCents=0)
        const inboundMessage = await storage.createMessage({
          departmentId: channel.departmentId,
          channelId: channel.id,
          direction: 'IN',
          contactPhone: webhookEvent.from || '',
          messageType: webhookEvent.messageType || 'text',
          content: webhookEvent.content || '',
          metaMessageId: webhookEvent.messageId,
          status: 'entregue',
          metadata: webhookEvent.metadata,
          templateCategory: null, // Inbound messages don't use templates
          isFreeMessage: 1, // Inbound messages are always free
          costCents: 0, // Zero cost for inbound
        });

        Logger.info(
          `Inbound message received: ${inboundMessage.id} from ${webhookEvent.from}`,
          channel.departmentId
        );

        console.log(`[Webhook] Inbound message saved: ${inboundMessage.id}`);
        console.log(`[Webhook] From: ${webhookEvent.from}`);
        console.log(`[Webhook] Content: ${webhookEvent.content}`);

        // Respond to Meta immediately
        res.sendStatus(200);

        // Forward to department webhooks (async)
        setImmediate(async () => {
          try {
            const webhooks = await storage.getWebhooksByDepartment(channel.departmentId);
            
            for (const webhook of webhooks) {
              if (webhook.isActive === 0) continue;

              const events = webhook.events as string[];
              if (!events.includes('message.received')) continue;

              try {
                const callbackPayload = {
                  event: 'message.received',
                  messageId: inboundMessage.id,
                  metaMessageId: webhookEvent.messageId,
                  from: webhookEvent.from,
                  type: webhookEvent.messageType,
                  content: webhookEvent.content,
                  timestamp: webhookEvent.timestamp,
                  metadata: webhookEvent.metadata,
                  channel: {
                    id: channel.id,
                    phoneNumber: channel.phoneNumber,
                  },
                };

                await fetch(webhook.callbackUrl, {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'X-Nexus-Signature': webhook.secret || '',
                  },
                  body: JSON.stringify(callbackPayload),
                  signal: AbortSignal.timeout(10000),
                });

                Logger.info(`Forwarded message.received to ${webhook.callbackUrl}`, channel.departmentId);

              } catch (error) {
                Logger.error(`Failed to forward webhook to ${webhook.callbackUrl}`, channel.departmentId, error);
              }
            }
          } catch (error) {
            Logger.error('Error forwarding webhooks', channel.departmentId, error);
          }
        });

        return;
      }

      // Handle status updates
      if (webhookEvent.type === 'status') {
        // Find the message by Meta message ID
        const message = await storage.getMessageByMetaId(webhookEvent.messageId);
        
        if (!message) {
          Logger.warn(`Message not found for wamid: ${webhookEvent.messageId}`);
          return res.sendStatus(200);
        }

        // Map Meta API status (English) to Portuguese BR
        const statusPTBR = mapMetaStatusToPTBR(webhookEvent.status!);
        
        // Update message status with Meta-provided timestamp and error details
        await storage.updateMessageStatus(
          message.id, 
          statusPTBR,
          undefined,
          webhookEvent.timestamp,
          webhookEvent.errorMessage,
          webhookEvent.errorCode
        );

        // Finalize message cost when delivered (only for outbound messages)
        if (statusPTBR === 'entregue' && message.direction === 'OUT') {
          try {
            // CRITICAL: Use send time (sentAt or createdAt) as reference, not delivery time
            // This ensures CSW is evaluated at the moment the message was sent
            const referenceTimestamp = message.sentAt || new Date(message.createdAt);

            // Calculate final cost based on template category and CSW at send time
            const finalPricing = await pricingEngine.calculateMessageCost(
              message.direction,
              message.templateCategory,
              message.departmentId,
              message.contactPhone,
              referenceTimestamp
            );

            // Get current exchange rate
            const exchangeRate = await getUSDtoBRL();

            // ATOMIC UPDATE: Only updates if costFinalizedAt is NULL
            // This prevents double-charging even with duplicate/concurrent webhooks
            const result = await storage.setMessagePricing(message.id, {
              costCents: finalPricing.costCents,
              isFreeMessage: finalPricing.isFreeMessage ? 1 : 0,
              templateCategory: message.templateCategory,
              exchangeRateBRL: exchangeRate.toFixed(4),
              costFinalizedAt: new Date(),
            });

            if (result.success) {
              Logger.info(
                `Message ${message.id} finalized: cost=${finalPricing.costCents} cents, free=${finalPricing.isFreeMessage}, ref=${referenceTimestamp.toISOString()}`,
                message.departmentId
              );
            } else {
              Logger.info(
                `Message ${message.id} cost already finalized by concurrent process, skipping to prevent double-charging`,
                message.departmentId
              );
            }
          } catch (error) {
            Logger.error(
              `Failed to finalize pricing for message ${message.id}`,
              message.departmentId,
              error
            );
          }
        }

        if (webhookEvent.errorMessage) {
          Logger.error(
            `Message ${message.id} failed: ${webhookEvent.errorCode} - ${webhookEvent.errorMessage}`,
            message.departmentId
          );
        } else {
          Logger.info(
            `Message ${message.id} status updated to ${webhookEvent.status}`,
            message.departmentId
          );
        }

        // Respond to Meta immediately
        res.sendStatus(200);

        // Forward to department's configured webhooks (async)
        setImmediate(async () => {
          try {
            const webhooks = await storage.getWebhooksByDepartment(message.departmentId);
            
            for (const webhook of webhooks) {
              if (webhook.isActive === 0) continue;

              const eventType = `message.${webhookEvent.status}`;
              const events = webhook.events as string[];
              
              if (!events.includes(eventType)) continue;

              try {
                const callbackPayload = {
                  event: eventType,
                  messageId: message.id,
                  metaMessageId: webhookEvent.messageId,
                  status: webhookEvent.status,
                  timestamp: webhookEvent.timestamp,
                  contactPhone: message.contactPhone,
                  metadata: message.metadata,
                };

                await fetch(webhook.callbackUrl, {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    'X-Nexus-Signature': webhook.secret || '',
                  },
                  body: JSON.stringify(callbackPayload),
                  signal: AbortSignal.timeout(10000),
                });

                Logger.info(`Forwarded ${eventType} to ${webhook.callbackUrl}`, message.departmentId);

              } catch (error) {
                Logger.error(`Failed to forward webhook to ${webhook.callbackUrl}`, message.departmentId, error);
              }
            }
          } catch (error) {
            Logger.error('Error forwarding webhooks', message.departmentId, error);
          }
        });

        return;
      }

      // Unknown event type
      res.sendStatus(200);

    } catch (error) {
      Logger.error('Error processing Meta webhook', undefined, error);
      next(error);
    }
  });

  // ========== QUEUE WORKER INITIALIZATION ==========

  /**
   * Initialize queue workers for message processing
   * Each department gets its own worker
   */
  async function initializeWorkers() {
    Logger.info('Initializing queue workers...');

    // Get all departments
    const departments = await storage.listDepartments();

    for (const dept of departments) {
      if (dept.isActive === 0) continue;

      // Create worker for this department
      queueManager.createWorker(
        dept.id,
        dept.name,
        async (jobData) => {
          // Process message sending
          const { channelId, messageData, messageId } = jobData;

          try {
            // Get channel details
            const channel = await storage.getChannel(channelId);
            if (!channel) {
              throw new Error(`Channel ${channelId} not found`);
            }

            // Send via Meta API
            const wamid = await metaWrapper.sendMessage(
              channel.metaPhoneId,
              channel.metaToken,
              messageData
            );

            // Update message status
            await storage.updateMessageStatus(messageId, 'enviada', wamid);

            Logger.info(`Message sent successfully: ${messageId} (${wamid})`, dept.id);

          } catch (error) {
            // Extract error message and code from Meta API error
            let errorMessage = 'Unknown error';
            let errorCode: string | undefined;
            if (error instanceof Error) {
              errorMessage = error.message;
              // Extract error code and description if it's a Meta API Error
              const match = errorMessage.match(/Meta API Error \((\d+)\): (.+)/);
              if (match) {
                errorCode = match[1];
                errorMessage = match[2];
              }
            }
            
            Logger.error(`Failed to send message ${messageId}`, dept.id, error);
            
            // Mark message as failed in database (don't throw - this prevents webhook from being needed)
            await storage.updateMessageStatus(
              messageId, 
              'falhou',
              undefined,
              new Date(),
              errorMessage,
              errorCode
            );

            // Don't throw - we've already persisted the failure status
            // Throwing would cause BullMQ to retry, but Meta API errors are usually not transient
          }
        }
      );
    }

    Logger.info(`Queue workers initialized for ${departments.length} departments`);
  }

  // Initialize workers on startup
  await initializeWorkers();

  // ========== ERROR HANDLERS (Must be last, only for API routes) ==========
  // Only apply notFoundHandler to /api routes so Vite can serve the frontend
  app.use('/api', notFoundHandler);
  app.use(errorHandler);

  const httpServer = createServer(app);
  return httpServer;
}
