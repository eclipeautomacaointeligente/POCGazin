import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { authenticate, authenticateAdmin, checkResourceOwnership } from "./middleware/auth";
import { requestLogger, auditLogger, errorHandler, notFoundHandler, Logger } from "./middleware/logger";
import { queueManager } from "./services/queue-manager";
import { metaWrapper } from "./services/meta-wrapper";
import { 
  insertDepartmentSchema, 
  insertChannelSchema, 
  insertMessageSchema,
  insertWebhookConfigSchema,
  type SendMessageRequest,
  type SendMessageResponse,
} from "@shared/schema";
import { z } from "zod";

export async function registerRoutes(app: Express): Promise<Server> {
  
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
          error: 'Validation failed',
          details: validation.error.errors,
        });
      }

      const department = await storage.createDepartment(validation.data);
      
      Logger.info(`Department created: ${department.name} (${department.id})`);

      res.status(201).json({
        success: true,
        data: department,
        message: 'Department created successfully. Store the API key securely - it will not be shown again!',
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
          error: 'Department not found',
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
          error: 'Department not found',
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
          error: 'Department not found',
        });
      }

      Logger.info(`Department deleted: ${req.params.id}`);

      res.json({
        success: true,
        message: 'Department deleted successfully',
      });

    } catch (error) {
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
          error: 'Validation failed',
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
          error: 'Channel not found',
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
          error: 'Channel not found',
        });
      }

      Logger.info(`Channel deleted: ${req.params.id}`, req.departmentId);

      res.json({
        success: true,
        message: 'Channel deleted successfully',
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
          error: 'Validation failed',
          details: validation.error.errors,
        });
      }

      const messageData = validation.data as SendMessageRequest;
      const departmentId = req.departmentId!;
      const department = req.department!;

      // Get active channel for this department
      const channel = await storage.getActiveChannelForDepartment(departmentId);
      
      if (!channel) {
        return res.status(400).json({
          success: false,
          error: 'No active channel configured for this department',
          code: 'NO_ACTIVE_CHANNEL',
        });
      }

      // Create message record in database (status: queued)
      const message = await storage.createMessage({
        channelId: channel.id,
        departmentId: departmentId,
        contactPhone: messageData.to,
        direction: 'OUT',
        status: 'queued',
        content: messageData.content,
        messageType: messageData.type,
        templateName: messageData.templateName,
        templateVariables: messageData.templateVariables as any,
        metadata: messageData.metadata as any,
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
      await queueManager.enqueueMessage(
        departmentId,
        department.name,
        channel.id,
        messageData,
        message.id
      );

      // Return success response immediately (message will be sent async)
      const response: SendMessageResponse = {
        success: true,
        messageId: message.id,
        status: 'queued',
      };

      res.status(202).json(response); // 202 Accepted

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
          error: 'Validation failed',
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
            await storage.updateMessageStatus(messageId, 'sent', wamid);

            Logger.info(`Message sent successfully: ${messageId} (${wamid})`, dept.id);

          } catch (error) {
            Logger.error(`Failed to send message ${messageId}`, dept.id, error);
            
            // Update message with error
            await storage.createMessage({
              ...(await storage.getMessage(messageId))!,
              status: 'failed',
              errorMessage: error instanceof Error ? error.message : 'Unknown error',
            } as any);

            throw error; // Let BullMQ handle retry
          }
        }
      );
    }

    Logger.info(`Queue workers initialized for ${departments.length} departments`);
  }

  // Initialize workers on startup
  await initializeWorkers();

  // ========== ERROR HANDLERS (Must be last) ==========
  app.use(notFoundHandler);
  app.use(errorHandler);

  const httpServer = createServer(app);
  return httpServer;
}
