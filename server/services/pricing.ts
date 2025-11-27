import type { IStorage } from '../storage';

/**
 * WhatsApp Business API Pricing Engine
 * 
 * Based on Meta's official pricing model (effective July 1, 2025)
 * Source: https://developers.facebook.com/docs/whatsapp/pricing
 * 
 * Key Rules:
 * 1. Pricing is per-message, not per-conversation
 * 2. Only DELIVERED (status='entregue') outbound messages are charged
 * 3. Inbound messages (direction='IN') are always FREE
 * 4. 24-Hour Customer Service Window (CSW):
 *    - Opens when customer sends first message
 *    - Utility and Service messages are FREE within CSW
 *    - Marketing and Authentication are always charged
 * 5. Template category determines the rate
 */

// Official Meta pricing for Brazil (in BRL cents)
// Source: https://business.whatsapp.com/products/platform-pricing
export const MESSAGE_COSTS_CENTS_BRAZIL = {
  // Marketing: Promotions, offers, campaigns
  MARKETING: 42, // R$ 0.42 per message (always charged)
  
  // Utility: Order confirmations, shipping updates, transactional
  UTILITY: 7, // R$ 0.071 per message (FREE in 24h CSW, charged outside)
  
  // Authentication: OTPs, 2FA codes
  AUTHENTICATION: 4, // R$ 0.041 per message (charged, unless in FEP)
  
  // Service/Free-form: Customer service replies
  SERVICE: 0, // FREE within 24h CSW (per Meta's new model)
  
  // Default (conservative - assume Marketing)
  DEFAULT: 42,
} as const;

// Customer Service Window duration (24 hours in milliseconds)
const CSW_DURATION_MS = 24 * 60 * 60 * 1000;

export class PricingEngine {
  private storage: IStorage;

  constructor(storage: IStorage) {
    this.storage = storage;
  }

  /**
   * Calculate the cost of a message based on template category and CSW status
   * 
   * @param direction - IN (inbound) or OUT (outbound)
   * @param templateCategory - MARKETING, UTILITY, AUTHENTICATION, or null (service)
   * @param departmentId - Department ID to check CSW
   * @param contactPhone - Contact phone number to check CSW
   * @param referenceTimestamp - Timestamp to evaluate CSW against (send time, not delivery time)
   * @returns Object with costCents and isFreeMessage flag
   */
  async calculateMessageCost(
    direction: 'IN' | 'OUT',
    templateCategory: string | null,
    departmentId: string,
    contactPhone: string,
    referenceTimestamp: Date = new Date()
  ): Promise<{ costCents: number; isFreeMessage: boolean }> {
    // Rule 1: All inbound messages are FREE
    if (direction === 'IN') {
      return { costCents: 0, isFreeMessage: true };
    }

    // Rule 2: Check if we're within the 24-hour Customer Service Window
    // CRITICAL: Use referenceTimestamp (send time), not current time
    const isWithinCSW = await this.isWithinCustomerServiceWindow(
      departmentId, 
      contactPhone, 
      referenceTimestamp
    );

    // Rule 3: Apply pricing based on template category
    if (!templateCategory || templateCategory === 'SERVICE') {
      // Service/free-form messages: FREE within CSW, CHARGED outside (Meta policy)
      // Outside CSW, businesses must use templates, so this shouldn't happen
      if (isWithinCSW) {
        return { costCents: 0, isFreeMessage: true };
      }
      // Conservative: Charge at marketing rate if outside CSW (shouldn't be sent)
      return { 
        costCents: MESSAGE_COSTS_CENTS_BRAZIL.MARKETING, 
        isFreeMessage: false 
      };
    }

    switch (templateCategory) {
      case 'MARKETING':
        // Marketing: Always charged (even within CSW)
        return { 
          costCents: MESSAGE_COSTS_CENTS_BRAZIL.MARKETING, 
          isFreeMessage: false 
        };

      case 'UTILITY':
        // Utility: FREE within CSW, charged outside
        if (isWithinCSW) {
          return { costCents: 0, isFreeMessage: true };
        }
        return { 
          costCents: MESSAGE_COSTS_CENTS_BRAZIL.UTILITY, 
          isFreeMessage: false 
        };

      case 'AUTHENTICATION':
        // Authentication: Always charged (unless in FEP, which we're not implementing yet)
        return { 
          costCents: MESSAGE_COSTS_CENTS_BRAZIL.AUTHENTICATION, 
          isFreeMessage: false 
        };

      default:
        // Unknown category: Use conservative default (Marketing rate)
        return { 
          costCents: MESSAGE_COSTS_CENTS_BRAZIL.DEFAULT, 
          isFreeMessage: false 
        };
    }
  }

  /**
   * Check if we're within the 24-hour Customer Service Window
   * 
   * CSW opens when a customer sends an inbound message.
   * It lasts for 24 hours from the last inbound message.
   * 
   * @param departmentId - Department ID
   * @param contactPhone - Contact phone number
   * @param referenceTimestamp - Timestamp to evaluate CSW against (send time, not delivery time)
   * @returns true if within 24h window, false otherwise
   */
  private async isWithinCustomerServiceWindow(
    departmentId: string,
    contactPhone: string,
    referenceTimestamp: Date = new Date()
  ): Promise<boolean> {
    try {
      console.log(`[PricingEngine] Checking CSW for contact: ${contactPhone}`);
      console.log(`[PricingEngine] Department ID: ${departmentId}`);
      console.log(`[PricingEngine] Reference timestamp: ${referenceTimestamp.toISOString()}`);
      
      const lastInboundTimestamp = await this.storage.getLastInboundTimestamp(
        departmentId,
        contactPhone
      );

      console.log(`[PricingEngine] Last inbound timestamp: ${lastInboundTimestamp ? lastInboundTimestamp.toISOString() : 'null'}`);

      if (!lastInboundTimestamp) {
        // No previous inbound message from this contact
        console.log('[PricingEngine] No inbound message found for this contact');
        return false;
      }

      // CRITICAL: Compare against referenceTimestamp (send time), not current time
      const timeSinceLastInbound = referenceTimestamp.getTime() - lastInboundTimestamp.getTime();
      const hoursAgo = (timeSinceLastInbound / (1000 * 60 * 60)).toFixed(2);
      const isWithin = timeSinceLastInbound <= CSW_DURATION_MS;
      
      console.log(`[PricingEngine] Time since last inbound: ${hoursAgo} hours`);
      console.log(`[PricingEngine] Within 24h CSW: ${isWithin}`);
      
      return isWithin;

    } catch (error) {
      // If we can't determine CSW status, be conservative and charge
      console.error('[PricingEngine] Error checking CSW:', error);
      return false;
    }
  }

  /**
   * Get the rate for a specific template category
   * 
   * @param templateCategory - MARKETING, UTILITY, AUTHENTICATION, SERVICE
   * @returns Cost in BRL cents
   */
  getCategoryRate(templateCategory: string | null): number {
    if (!templateCategory) return MESSAGE_COSTS_CENTS_BRAZIL.SERVICE;

    switch (templateCategory) {
      case 'MARKETING':
        return MESSAGE_COSTS_CENTS_BRAZIL.MARKETING;
      case 'UTILITY':
        return MESSAGE_COSTS_CENTS_BRAZIL.UTILITY;
      case 'AUTHENTICATION':
        return MESSAGE_COSTS_CENTS_BRAZIL.AUTHENTICATION;
      case 'SERVICE':
        return MESSAGE_COSTS_CENTS_BRAZIL.SERVICE;
      default:
        return MESSAGE_COSTS_CENTS_BRAZIL.DEFAULT;
    }
  }

  /**
   * Estimate the cost of a message at send-time (before delivery)
   * This is used for budget checking
   * 
   * Note: The actual cost is finalized at delivery time
   * 
   * @param templateCategory - MARKETING, UTILITY, AUTHENTICATION, SERVICE
   * @param departmentId - Department ID
   * @param contactPhone - Contact phone number
   * @returns Estimated cost in BRL cents
   */
  async estimateMessageCost(
    templateCategory: string | null,
    departmentId: string,
    contactPhone: string
  ): Promise<number> {
    const { costCents } = await this.calculateMessageCost(
      'OUT',
      templateCategory,
      departmentId,
      contactPhone
    );
    return costCents;
  }
}
