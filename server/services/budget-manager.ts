import { DatabaseStorage } from '../storage';
import { Logger } from '../middleware/logger';

/**
 * BudgetManager - Handles budget tracking and enforcement
 * 
 * Responsibilities:
 * - Calculate monthly spending per department
 * - Check if department is within budget
 * - Auto-block departments that exceed budget
 * - Calculate message costs based on Meta pricing
 */

// Meta WhatsApp Business API Pricing (Brazil - November 2025)
// Source: https://developers.facebook.com/docs/whatsapp/pricing
const MESSAGE_COSTS_CENTS = {
  // Marketing conversations (user-initiated within 24h window)
  marketing: 65, // R$ 0.65 per message
  
  // Utility conversations (transactional, OTPs, etc)
  utility: 40, // R$ 0.40 per message
  
  // Authentication conversations (OTP codes)
  authentication: 35, // R$ 0.35 per message
  
  // Service conversations (customer service)
  service: 30, // R$ 0.30 per message
  
  // Default (assume marketing for safety)
  default: 65,
};

export class BudgetManager {
  private storage: DatabaseStorage;

  constructor(storage: DatabaseStorage) {
    this.storage = storage;
  }

  /**
   * Calculate cost of a message based on type
   * For now, uses a simple flat rate - can be enhanced with conversation categorization
   */
  calculateMessageCost(messageType: string): number {
    // Map message types to conversation categories
    // This is simplified - in production, you'd track conversation windows
    switch (messageType) {
      case 'template':
        return MESSAGE_COSTS_CENTS.utility; // Templates are usually transactional
      case 'text':
        return MESSAGE_COSTS_CENTS.service; // Regular messages are service
      default:
        return MESSAGE_COSTS_CENTS.default; // Safe default
    }
  }

  /**
   * Get monthly spending for a department
   * Calculates total cost of ALL messages (including queued) in current month
   * Uses DB-level aggregation for efficiency and accuracy
   */
  async getMonthlySpending(departmentId: string): Promise<number> {
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const endOfMonth = new Date();
    endOfMonth.setMonth(endOfMonth.getMonth() + 1);
    endOfMonth.setDate(0);
    endOfMonth.setHours(23, 59, 59, 999);

    // Use DB aggregation to get monthly spending
    // Include ALL messages (queued, sent, delivered, read) except failed ones
    // Failed messages don't count towards budget as they weren't successfully processed
    const totalCostCents = await this.storage.getMonthlySpendingByDepartment(
      departmentId,
      startOfMonth,
      endOfMonth
    );

    return totalCostCents;
  }

  /**
   * Check if department can send a message (within budget)
   * Returns { allowed: boolean, reason?: string, currentSpending: number, limit: number }
   */
  async checkBudget(departmentId: string, messageCost: number): Promise<{
    allowed: boolean;
    reason?: string;
    currentSpending: number;
    limit: number;
    remaining: number;
  }> {
    // Get department budget limit
    const department = await this.storage.getDepartment(departmentId);
    
    if (!department) {
      return {
        allowed: false,
        reason: 'Department not found',
        currentSpending: 0,
        limit: 0,
        remaining: 0,
      };
    }

    // If no budget limit set, allow (unlimited)
    const budgetLimit = department.monthlyBudgetLimit || 0;
    if (budgetLimit === 0) {
      return {
        allowed: true,
        currentSpending: 0,
        limit: 0,
        remaining: 0,
      };
    }

    // Get current monthly spending
    const currentSpending = await this.getMonthlySpending(departmentId);
    const projectedSpending = currentSpending + messageCost;

    // Check if this message would exceed the budget
    if (projectedSpending > budgetLimit) {
      Logger.warn(
        `Budget exceeded: ${projectedSpending} cents > ${budgetLimit} cents`,
        departmentId
      );

      // Auto-block department if they try to exceed budget
      await this.storage.updateDepartment(departmentId, { isActive: 0 });
      Logger.info(`Department auto-blocked for budget violation`, departmentId);

      return {
        allowed: false,
        reason: `Monthly budget exceeded (${projectedSpending/100} > ${budgetLimit/100} BRL)`,
        currentSpending,
        limit: budgetLimit,
        remaining: budgetLimit - currentSpending,
      };
    }

    return {
      allowed: true,
      currentSpending,
      limit: budgetLimit,
      remaining: budgetLimit - currentSpending,
    };
  }

  /**
   * Get budget summary for a department
   */
  async getBudgetSummary(departmentId: string): Promise<{
    limitCents: number;
    spentCents: number;
    remainingCents: number;
    percentageUsed: number;
    isBlocked: boolean;
  }> {
    const department = await this.storage.getDepartment(departmentId);
    
    if (!department) {
      throw new Error('Department not found');
    }

    const limitCents = department.monthlyBudgetLimit || 0;
    const spentCents = await this.getMonthlySpending(departmentId);
    const remainingCents = Math.max(0, limitCents - spentCents);
    const percentageUsed = limitCents > 0 ? (spentCents / limitCents) * 100 : 0;

    return {
      limitCents,
      spentCents,
      remainingCents,
      percentageUsed,
      isBlocked: department.isActive === 0,
    };
  }
}
