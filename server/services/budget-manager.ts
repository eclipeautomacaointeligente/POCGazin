import { DatabaseStorage } from '../storage';
import { Logger } from '../middleware/logger';
import { PricingEngine } from './pricing';

/**
 * BudgetManager - Handles budget tracking and enforcement
 * 
 * Responsibilities:
 * - Calculate monthly spending per department
 * - Check if department is within budget
 * - Auto-block departments that exceed budget
 * - Calculate message costs based on Meta pricing (delivery-based)
 * 
 * IMPORTANT: Budget is now based on DELIVERED messages only.
 * Queued or sent messages do NOT count toward budget until delivered.
 */

export class BudgetManager {
  private storage: DatabaseStorage;
  private pricingEngine: PricingEngine;

  constructor(storage: DatabaseStorage) {
    this.storage = storage;
    this.pricingEngine = new PricingEngine(storage);
  }

  /**
   * Estimate the cost of a message at send-time (for budget checking)
   * 
   * This is an ESTIMATE only. The actual cost is finalized at delivery time.
   * 
   * @param templateCategory - MARKETING, UTILITY, AUTHENTICATION, or null (service)
   * @param departmentId - Department ID
   * @param contactPhone - Contact phone number
   * @returns Estimated cost in BRL cents
   */
  async estimateMessageCost(
    templateCategory: string | null,
    departmentId: string,
    contactPhone: string
  ): Promise<number> {
    return await this.pricingEngine.estimateMessageCost(
      templateCategory,
      departmentId,
      contactPhone
    );
  }

  /**
   * Get monthly spending for a department
   * Calculates total cost of DELIVERED outbound messages in current month
   * Uses DB-level aggregation for efficiency and accuracy
   * 
   * IMPORTANT: Only counts status='entregue' and direction='OUT' messages
   * Per Meta's billing model, only delivered messages are charged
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
    // Only DELIVERED outbound messages count toward budget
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
