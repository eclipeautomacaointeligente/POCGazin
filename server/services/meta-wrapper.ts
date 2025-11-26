import { SendMessageRequest } from '@shared/schema';
import crypto from 'crypto';

/**
 * MetaWrapper - Abstraction layer for WhatsApp Business API (Meta)
 * 
 * This service isolates the complexity of Meta's API from the rest of the application.
 * Departments don't need to know how Meta's API works - they just send simple requests.
 * 
 * Future Enhancement: This will make actual API calls to Meta's Graph API
 * For now, it simulates the behavior for infrastructure testing
 */

interface MetaSendResponse {
  messaging_product: string;
  contacts: Array<{
    input: string;
    wa_id: string;
  }>;
  messages: Array<{
    id: string; // wamid format
  }>;
}

interface MetaErrorResponse {
  error: {
    message: string;
    type: string;
    code: number;
    error_subcode?: number;
    fbtrace_id: string;
  };
}

export class MetaWrapper {
  private readonly META_API_VERSION = 'v21.0';
  private readonly META_BASE_URL = 'https://graph.facebook.com';

  /**
   * Send a message via WhatsApp Business API
   * 
   * @param phoneNumberId - Meta Phone Number ID from the Channel
   * @param accessToken - Access token for authentication
   * @param message - Message data from the client
   * @returns Meta message ID (wamid format)
   */
  async sendMessage(
    phoneNumberId: string,
    accessToken: string,
    message: SendMessageRequest & { templateLanguage?: string }
  ): Promise<string> {
    try {
      // Build the Meta API request payload based on message type
      const payload = this.buildMetaPayload(message, message.templateLanguage);

      console.log(`[MetaWrapper] Sending message to Meta API`);
      console.log(`[MetaWrapper] Phone Number ID: ${phoneNumberId}`);
      console.log(`[MetaWrapper] Recipient: ${message.to}`);

      // Make actual API call to Meta's WhatsApp Business API
      const url = `${this.META_BASE_URL}/${this.META_API_VERSION}/${phoneNumberId}/messages`;
      
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorData: MetaErrorResponse = await response.json();
        console.error('[MetaWrapper] Meta API Error:', errorData);
        
        throw new Error(
          `Meta API Error (${errorData.error.code}): ${errorData.error.message}`
        );
      }

      const result: MetaSendResponse = await response.json();
      
      // Extract the WhatsApp message ID (wamid)
      const wamid = result.messages[0].id;
      
      console.log(`[MetaWrapper] Message sent successfully. WAMID: ${wamid}`);
      return wamid;

    } catch (error) {
      console.error('[MetaWrapper] Error sending message:', error);
      
      if (error instanceof Error && error.message.includes('Meta API Error')) {
        throw error; // Re-throw Meta API errors with original message
      }
      
      throw new Error(`Failed to send message via Meta API: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Build Meta API payload based on message type
   * Converts simple client request into Meta's complex JSON structure
   */
  private buildMetaPayload(message: SendMessageRequest, templateLanguage?: string): any {
    const basePayload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: message.to,
    };

    switch (message.type) {
      case 'text':
        return {
          ...basePayload,
          type: 'text',
          text: {
            preview_url: false,
            body: message.content || '',
          },
        };

      case 'template':
        return {
          ...basePayload,
          type: 'template',
          template: {
            name: message.templateName,
            language: {
              code: templateLanguage || 'pt_BR', // Use provided language or default to Brazilian Portuguese
            },
            components: message.templateVariables?.length ? [
              {
                type: 'body',
                parameters: message.templateVariables.map((value) => ({
                  type: 'text',
                  text: value,
                })),
              },
            ] : [],
          },
        };

      case 'image':
        // Future: support image URLs
        return {
          ...basePayload,
          type: 'image',
          image: {
            link: message.content || '',
            caption: message.metadata?.caption || '',
          },
        };

      case 'document':
        // Future: support document URLs
        return {
          ...basePayload,
          type: 'document',
          document: {
            link: message.content || '',
            filename: message.metadata?.filename || 'document.pdf',
            caption: message.metadata?.caption || '',
          },
        };

      default:
        throw new Error(`Unsupported message type: ${message.type}`);
    }
  }

  /**
   * Parse webhook events from Meta
   * Handles both status updates and incoming messages
   */
  parseWebhookEvent(webhookPayload: any): {
    type: 'status' | 'message';
    messageId: string;
    status?: 'sent' | 'delivered' | 'read' | 'failed';
    timestamp: Date;
    from?: string;
    phoneNumberId?: string;
    messageType?: string;
    content?: string;
    metadata?: any;
    errorMessage?: string;
    errorCode?: string;
  } | null {
    try {
      // Meta webhook structure varies by event type
      const entry = webhookPayload.entry?.[0];
      const changes = entry?.changes?.[0];
      const value = changes?.value;

      if (!value) {
        console.log('[MetaWrapper] No value in webhook payload');
        return null;
      }

      // Handle status updates
      if (value.statuses && value.statuses.length > 0) {
        const status = value.statuses[0];
        
        // Capture error details if status is failed
        let errorMessage: string | undefined;
        let errorCode: string | undefined;
        
        if (status.status === 'failed' && status.errors && status.errors.length > 0) {
          const error = status.errors[0];
          errorCode = error.code?.toString();
          errorMessage = error.title || error.message || 'Message delivery failed';
          console.log(`[MetaWrapper] Message failed with error ${errorCode}: ${errorMessage}`);
        }
        
        return {
          type: 'status',
          messageId: status.id,
          status: status.status as any,
          timestamp: new Date(parseInt(status.timestamp) * 1000),
          errorMessage,
          errorCode,
        };
      }

      // Handle incoming messages
      if (value.messages && value.messages.length > 0) {
        const message = value.messages[0];
        const contact = value.contacts?.[0];
        const phoneNumberId = value.metadata?.phone_number_id;

        let content = '';
        let metadata: any = {};

        // Extract content based on message type
        switch (message.type) {
          case 'text':
            content = message.text?.body || '';
            break;
          case 'image':
            content = message.image?.id || '';
            metadata = { caption: message.image?.caption, mime_type: message.image?.mime_type };
            break;
          case 'document':
            content = message.document?.id || '';
            metadata = { 
              filename: message.document?.filename, 
              caption: message.document?.caption,
              mime_type: message.document?.mime_type 
            };
            break;
          case 'audio':
            content = message.audio?.id || '';
            metadata = { mime_type: message.audio?.mime_type };
            break;
          case 'video':
            content = message.video?.id || '';
            metadata = { caption: message.video?.caption, mime_type: message.video?.mime_type };
            break;
          case 'location':
            content = `${message.location?.latitude},${message.location?.longitude}`;
            metadata = { 
              name: message.location?.name, 
              address: message.location?.address 
            };
            break;
          case 'button':
            content = message.button?.text || message.button?.payload || '';
            break;
          case 'interactive':
            content = message.interactive?.button_reply?.title || 
                     message.interactive?.list_reply?.title || '';
            metadata = message.interactive;
            break;
          default:
            content = JSON.stringify(message);
        }

        return {
          type: 'message',
          messageId: message.id,
          timestamp: new Date(parseInt(message.timestamp) * 1000),
          from: message.from,
          phoneNumberId: phoneNumberId,
          messageType: message.type,
          content: content,
          metadata: {
            ...metadata,
            contactName: contact?.profile?.name,
            waId: contact?.wa_id,
          },
        };
      }

      console.log('[MetaWrapper] Unknown webhook event type:', JSON.stringify(webhookPayload).substring(0, 200));
      return null;
    } catch (error) {
      console.error('[MetaWrapper] Error parsing webhook event:', error);
      return null;
    }
  }

  /**
   * Verify webhook signature from Meta
   * Ensures webhook requests are authentic
   * 
   * @param payload - Raw request body as string
   * @param signature - X-Hub-Signature-256 header value (format: sha256=<hex>)
   * @param appSecret - Meta App Secret
   * @returns true if signature is valid
   */
  verifyWebhookSignature(payload: string, signature: string, appSecret: string): boolean {
    if (!signature || !signature.toLowerCase().startsWith('sha256=')) {
      console.warn('[MetaWrapper] Invalid signature format');
      return false;
    }

    try {
      // Extract the hash from the signature (remove 'sha256=' prefix)
      const signatureHash = signature.substring(7).toLowerCase();
      
      // Calculate expected signature using HMAC SHA-256
      const expectedSignature = crypto
        .createHmac('sha256', appSecret)
        .update(payload)
        .digest('hex');
      
      // Convert hex strings to buffers for timing-safe comparison
      const signatureBuffer = Buffer.from(signatureHash, 'hex');
      const expectedBuffer = Buffer.from(expectedSignature, 'hex');
      
      // Ensure buffers are same length (timingSafeEqual requires this)
      if (signatureBuffer.length !== expectedBuffer.length) {
        console.warn('[MetaWrapper] Signature length mismatch');
        return false;
      }
      
      // Use timing-safe comparison to prevent timing attacks
      const isValid = crypto.timingSafeEqual(signatureBuffer, expectedBuffer);
      
      if (!isValid) {
        console.warn('[MetaWrapper] Webhook signature verification failed');
      }
      
      return isValid;
    } catch (error) {
      console.error('[MetaWrapper] Error verifying webhook signature:', error);
      return false;
    }
  }

  /**
   * Validate Meta Phone Number ID format
   */
  isValidPhoneNumberId(phoneNumberId: string): boolean {
    // Meta Phone Number IDs are typically 15-digit numbers
    return /^\d{15,}$/.test(phoneNumberId);
  }

  /**
   * Validate Meta Access Token format
   */
  isValidAccessToken(token: string): boolean {
    // Basic validation - tokens are typically long alphanumeric strings
    return token.length > 50 && /^[A-Za-z0-9_-]+$/.test(token);
  }

  /**
   * Fetch message templates from Meta WhatsApp Business API
   * 
   * @param wabaId - WhatsApp Business Account ID
   * @param accessToken - Access token with whatsapp_business_management permission
   * @returns Array of templates with name, content, variables, etc.
   */
  async fetchTemplates(wabaId: string, accessToken: string): Promise<MetaTemplate[]> {
    try {
      console.log(`[MetaWrapper] Fetching templates for WABA: ${wabaId}`);
      
      const url = `${this.META_BASE_URL}/${this.META_API_VERSION}/${wabaId}/message_templates?status=APPROVED&limit=100`;
      
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData: MetaErrorResponse = await response.json();
        console.error('[MetaWrapper] Meta API Error fetching templates:', errorData);
        throw new Error(
          `Meta API Error (${errorData.error.code}): ${errorData.error.message}`
        );
      }

      const result = await response.json();
      const templates: MetaTemplate[] = [];

      for (const template of result.data || []) {
        // Extract body component to get content and variable count
        const bodyComponent = template.components?.find((c: any) => c.type === 'BODY');
        const content = bodyComponent?.text || '';
        
        // Count variables ({{1}}, {{2}}, etc.)
        const variableMatches = content.match(/\{\{\d+\}\}/g);
        const variableCount = variableMatches ? variableMatches.length : 0;

        templates.push({
          name: template.name,
          status: template.status,
          category: template.category || 'UTILITY',
          language: template.language || 'pt_BR',
          content: content,
          variableCount: variableCount,
          components: template.components,
          metaTemplateId: template.id,
        });
      }

      console.log(`[MetaWrapper] Fetched ${templates.length} approved templates`);
      return templates;

    } catch (error) {
      console.error('[MetaWrapper] Error fetching templates:', error);
      throw error;
    }
  }
}

// Type definitions for Meta templates
export interface MetaTemplate {
  name: string;
  status: string;
  category: string;
  language: string;
  content: string;
  variableCount: number;
  components?: any[];
  metaTemplateId?: string;
}

// Singleton instance
export const metaWrapper = new MetaWrapper();
