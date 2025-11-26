import { Request, Response, NextFunction } from 'express';
import { storage } from '../storage';
import { Department } from '@shared/schema';

// Extend Express Request type to include authenticated department
declare global {
  namespace Express {
    interface Request {
      department?: Department;
      departmentId?: string;
    }
  }
}

/**
 * Authentication Middleware
 * 
 * Validates the X-Nexus-Token header against stored department API keys
 * Injects the authenticated department into the request object
 * 
 * Usage:
 *   app.post('/api/v1/send', authenticate, async (req, res) => {
 *     const departmentId = req.departmentId; // Available here
 *   });
 */
export async function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    // Extract API key from header
    const apiKey = req.headers['x-nexus-token'] as string;

    if (!apiKey) {
      res.status(401).json({
        success: false,
        error: 'Missing X-Nexus-Token header',
        code: 'AUTH_MISSING_TOKEN',
      });
      return;
    }

    // Validate API key format (should start with sk_)
    if (!apiKey.startsWith('sk_')) {
      res.status(401).json({
        success: false,
        error: 'Invalid API key format',
        code: 'AUTH_INVALID_FORMAT',
      });
      return;
    }

    // Find department by API key (includes bcrypt comparison)
    const department = await storage.getDepartmentByApiKey(apiKey);

    if (!department) {
      res.status(401).json({
        success: false,
        error: 'Invalid API key',
        code: 'AUTH_INVALID_KEY',
      });
      return;
    }

    // Check if department is active
    if (department.isActive === 0) {
      res.status(403).json({
        success: false,
        error: 'Department is inactive',
        code: 'AUTH_DEPARTMENT_INACTIVE',
      });
      return;
    }

    // Inject department info into request
    req.department = department;
    req.departmentId = department.id;

    console.log(`[Auth] Authenticated department: ${department.name} (${department.id})`);
    next();

  } catch (error) {
    console.error('[Auth] Authentication error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal authentication error',
      code: 'AUTH_INTERNAL_ERROR',
    });
  }
}

/**
 * Optional authentication middleware
 * Similar to authenticate but doesn't fail if no token is provided
 * Useful for endpoints that have different behavior for authenticated vs unauthenticated users
 */
export async function optionalAuthenticate(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const apiKey = req.headers['x-nexus-token'] as string;

    if (!apiKey) {
      // No token provided, continue without authentication
      next();
      return;
    }

    if (!apiKey.startsWith('sk_')) {
      // Invalid format, continue without authentication
      next();
      return;
    }

    const department = await storage.getDepartmentByApiKey(apiKey);

    if (department && department.isActive === 1) {
      req.department = department;
      req.departmentId = department.id;
      console.log(`[Auth] Optional auth succeeded for department: ${department.name}`);
    }

    next();

  } catch (error) {
    console.error('[Auth] Optional authentication error:', error);
    // Don't fail, just continue without auth
    next();
  }
}

/**
 * Admin authentication middleware
 * For super admin endpoints that require special privileges
 * 
 * CRITICAL: ADMIN_API_KEY environment variable is REQUIRED
 * System will fail-fast on startup if not set
 */
export async function authenticateAdmin(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const adminKey = process.env.ADMIN_API_KEY;
  
  // This should never happen if startup validation works, but double-check
  if (!adminKey) {
    console.error('[Auth] CRITICAL: ADMIN_API_KEY not configured!');
    res.status(500).json({
      success: false,
      error: 'Server misconfiguration - contact administrator',
      code: 'AUTH_CONFIG_ERROR',
    });
    return;
  }

  const providedKey = req.headers['x-nexus-admin-token'] as string;

  if (!providedKey || providedKey !== adminKey) {
    res.status(403).json({
      success: false,
      error: 'Forbidden - Admin access required',
      code: 'AUTH_ADMIN_REQUIRED',
    });
    return;
  }

  console.log('[Auth] Admin authenticated');
  next();
}

/**
 * Validate that ADMIN_API_KEY is configured
 * Called during server startup to fail-fast if security is compromised
 */
export function validateAdminKey(): void {
  if (!process.env.ADMIN_API_KEY) {
    console.error('');
    console.error('═══════════════════════════════════════════════════════');
    console.error('  CRITICAL SECURITY ERROR: ADMIN_API_KEY not configured');
    console.error('═══════════════════════════════════════════════════════');
    console.error('');
    console.error('  The ADMIN_API_KEY environment variable is REQUIRED');
    console.error('  for NexusCore Enterprise Gateway to start.');
    console.error('');
    console.error('  Set it in your environment:');
    console.error('    export ADMIN_API_KEY=your-secure-random-key-here');
    console.error('');
    console.error('  Generate a secure key with:');
    console.error('    openssl rand -hex 32');
    console.error('');
    console.error('═══════════════════════════════════════════════════════');
    console.error('');
    
    process.exit(1);
  }

  // Validate minimum key length
  if (process.env.ADMIN_API_KEY.length < 32) {
    console.error('');
    console.error('═══════════════════════════════════════════════════════');
    console.error('  SECURITY WARNING: ADMIN_API_KEY is too short');
    console.error('═══════════════════════════════════════════════════════');
    console.error('');
    console.error('  Your ADMIN_API_KEY must be at least 32 characters.');
    console.error('  Current length:', process.env.ADMIN_API_KEY.length);
    console.error('');
    console.error('  Generate a secure key with:');
    console.error('    openssl rand -hex 32');
    console.error('');
    console.error('═══════════════════════════════════════════════════════');
    console.error('');
    
    process.exit(1);
  }

  console.log('[Auth] Admin API key validated successfully');
}

/**
 * Resource ownership middleware
 * Ensures a department can only access its own resources
 * 
 * Usage:
 *   app.get('/api/v1/channels/:id', authenticate, checkOwnership('channel'), ...)
 */
export function checkResourceOwnership(resourceType: 'channel' | 'message' | 'webhook') {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const resourceId = req.params.id;
      const departmentId = req.departmentId;

      if (!departmentId) {
        res.status(401).json({
          success: false,
          error: 'Authentication required',
          code: 'AUTH_REQUIRED',
        });
        return;
      }

      let isOwner = false;

      switch (resourceType) {
        case 'channel':
          const channel = await storage.getChannel(resourceId);
          isOwner = channel?.departmentId === departmentId;
          break;
        
        case 'message':
          const message = await storage.getMessage(resourceId);
          isOwner = message?.departmentId === departmentId;
          break;
        
        case 'webhook':
          const webhooks = await storage.getWebhooksByDepartment(departmentId);
          isOwner = webhooks.some(w => w.id === resourceId);
          break;
      }

      if (!isOwner) {
        res.status(403).json({
          success: false,
          error: `You don't have access to this ${resourceType}`,
          code: 'AUTH_FORBIDDEN',
        });
        return;
      }

      next();

    } catch (error) {
      console.error(`[Auth] Ownership check error for ${resourceType}:`, error);
      res.status(500).json({
        success: false,
        error: 'Internal server error',
        code: 'INTERNAL_ERROR',
      });
    }
  };
}
