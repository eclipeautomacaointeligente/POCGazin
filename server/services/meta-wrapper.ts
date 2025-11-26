import { SendMessageRequest } from '@shared/schema';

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
    message: SendMessageRequest
  ): Promise<string> {
    try {
      // Build the Meta API request payload based on message type
      const payload = this.buildMetaPayload(message);

      // Simulate API call (will be replaced with actual HTTP request)
      console.log(`[MetaWrapper] Simulating send to Meta API`);
      console.log(`[MetaWrapper] Phone Number ID: ${phoneNumberId}`);
      console.log(`[MetaWrapper] Payload:`, JSON.stringify(payload, null, 2));

      // TODO: Replace with actual API call
      // const response = await fetch(
      //   `${this.META_BASE_URL}/${this.META_API_VERSION}/${phoneNumberId}/messages`,
      //   {
      //     method: 'POST',
      //     headers: {
      //       'Authorization': `Bearer ${accessToken}`,
      //       'Content-Type': 'application/json',
      //     },
      //     body: JSON.stringify(payload),
      //   }
      // );

      // For now, return a simulated wamid
      const simulatedWamid = `wamid.HBgLM${Date.now()}${Math.random().toString(36).substring(7)}`;
      
      console.log(`[MetaWrapper] Message sent successfully. WAMID: ${simulatedWamid}`);
      return simulatedWamid;

    } catch (error) {
      console.error('[MetaWrapper] Error sending message:', error);
      throw new Error(`Failed to send message via Meta API: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Build Meta API payload based on message type
   * Converts simple client request into Meta's complex JSON structure
   */
  private buildMetaPayload(message: SendMessageRequest): any {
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
              code: 'pt_BR', // Default to Brazilian Portuguese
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
   * Used to update message status (delivered, read, etc.)
   */
  parseWebhookEvent(webhookPayload: any): {
    messageId: string;
    status: 'sent' | 'delivered' | 'read' | 'failed';
    timestamp: Date;
  } | null {
    try {
      // Meta webhook structure varies by event type
      const entry = webhookPayload.entry?.[0];
      const changes = entry?.changes?.[0];
      const value = changes?.value;

      if (!value) {
        return null;
      }

      // Handle status updates
      if (value.statuses && value.statuses.length > 0) {
        const status = value.statuses[0];
        return {
          messageId: status.id,
          status: status.status as any,
          timestamp: new Date(parseInt(status.timestamp) * 1000),
        };
      }

      return null;
    } catch (error) {
      console.error('[MetaWrapper] Error parsing webhook event:', error);
      return null;
    }
  }

  /**
   * Verify webhook signature from Meta
   * Ensures webhook requests are authentic
   */
  verifyWebhookSignature(payload: string, signature: string, appSecret: string): boolean {
    // TODO: Implement HMAC SHA-256 verification
    // const expectedSignature = crypto
    //   .createHmac('sha256', appSecret)
    //   .update(payload)
    //   .digest('hex');
    // return signature === `sha256=${expectedSignature}`;
    
    console.log('[MetaWrapper] Webhook signature verification (simulated)');
    return true; // For now, always pass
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
}

// Singleton instance
export const metaWrapper = new MetaWrapper();
