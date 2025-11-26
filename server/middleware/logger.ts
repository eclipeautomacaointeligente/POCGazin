import { Request, Response, NextFunction } from 'express';
import { storage } from '../storage';

/**
 * Logger utility with department tagging
 * Ensures all logs are tagged with department ID for troubleshooting
 */
export class Logger {
  static info(message: string, departmentId?: string, metadata?: any) {
    const tag = departmentId ? `[Dept:${departmentId}]` : '[System]';
    console.log(`${tag} [INFO] ${message}`, metadata || '');
  }

  static error(message: string, departmentId?: string, error?: any) {
    const tag = departmentId ? `[Dept:${departmentId}]` : '[System]';
    console.error(`${tag} [ERROR] ${message}`, error || '');
  }

  static warn(message: string, departmentId?: string, metadata?: any) {
    const tag = departmentId ? `[Dept:${departmentId}]` : '[System]';
    console.warn(`${tag} [WARN] ${message}`, metadata || '');
  }

  static debug(message: string, departmentId?: string, metadata?: any) {
    if (process.env.NODE_ENV === 'development') {
      const tag = departmentId ? `[Dept:${departmentId}]` : '[System]';
      console.debug(`${tag} [DEBUG] ${message}`, metadata || '');
    }
  }
}

/**
 * Redact sensitive data from objects before logging
 * Masks appSecret, webhookVerifyToken, apiKey, accessToken
 */
function redactSecrets(obj: any): any {
  if (!obj || typeof obj !== 'object') {
    return obj;
  }

  if (Array.isArray(obj)) {
    return obj.map(item => redactSecrets(item));
  }

  const redacted: any = {};
  const sensitiveKeys = [
    'appSecret',
    'webhookVerifyToken',
    'apiKey',
    'accessToken',
    'token',
    'password',
    'secret',
  ];

  for (const [key, value] of Object.entries(obj)) {
    const lowerKey = key.toLowerCase();
    
    // Check if key is sensitive
    const isSensitive = sensitiveKeys.some(sensitiveKey => 
      lowerKey.includes(sensitiveKey.toLowerCase())
    );

    if (isSensitive && typeof value === 'string' && value.length > 0) {
      // Mask sensitive string: show first 4 and last 4 chars
      if (value.length > 8) {
        redacted[key] = `${value.substring(0, 4)}***${value.substring(value.length - 4)}`;
      } else {
        redacted[key] = '***';
      }
    } else if (typeof value === 'object' && value !== null) {
      // Recursively redact nested objects
      redacted[key] = redactSecrets(value);
    } else {
      redacted[key] = value;
    }
  }

  return redacted;
}

/**
 * Request logging middleware
 * Logs all incoming requests with department info if authenticated
 */
export function requestLogger(req: Request, res: Response, next: NextFunction) {
  const start = Date.now();
  const { method, path } = req;
  const departmentId = req.departmentId;

  // Log request
  Logger.info(`${method} ${path}`, departmentId);

  // Log response when finished
  res.on('finish', () => {
    const duration = Date.now() - start;
    const { statusCode } = res;
    
    if (statusCode >= 400) {
      Logger.error(
        `${method} ${path} - ${statusCode} (${duration}ms)`,
        departmentId
      );
    } else {
      Logger.info(
        `${method} ${path} - ${statusCode} (${duration}ms)`,
        departmentId
      );
    }
  });

  next();
}

/**
 * API request auditing middleware
 * Automatically logs all API requests to the database for compliance
 */
export function auditLogger(req: Request, res: Response, next: NextFunction) {
  const start = Date.now();
  
  // Capture original send function
  const originalSend = res.send;
  let responseBody: any;

  // Override send to capture response
  res.send = function(data: any): Response {
    responseBody = data;
    return originalSend.call(this, data);
  };

  // Log to database when response finishes
  res.on('finish', async () => {
    try {
      const processingTime = Date.now() - start;
      const departmentId = req.departmentId;

      // Only log if department is authenticated (skip public endpoints)
      if (!departmentId) {
        return;
      }

      // Parse response body if it's a string
      let parsedResponse;
      try {
        parsedResponse = typeof responseBody === 'string' 
          ? JSON.parse(responseBody) 
          : responseBody;
      } catch {
        parsedResponse = { raw: responseBody };
      }

      // Create audit log with redacted secrets
      await storage.createApiLog({
        departmentId,
        endpoint: req.path,
        method: req.method,
        requestPayload: redactSecrets(req.body) || null,
        responseStatus: res.statusCode,
        responseBody: redactSecrets(parsedResponse) || null,
        ipAddress: req.ip || req.socket.remoteAddress || null,
        userAgent: req.get('user-agent') || null,
        errorMessage: res.statusCode >= 400 ? parsedResponse?.error : null,
        processingTimeMs: processingTime,
      });

      Logger.debug(
        `Audit log created for ${req.method} ${req.path}`,
        departmentId
      );

    } catch (error) {
      Logger.error('Failed to create audit log', req.departmentId, error);
    }
  });

  next();
}

/**
 * Global error handler
 * Catches all unhandled errors and returns standardized error responses
 */
export function errorHandler(
  error: any,
  req: Request,
  res: Response,
  next: NextFunction
) {
  const departmentId = req.departmentId;
  
  Logger.error(
    `Unhandled error in ${req.method} ${req.path}`,
    departmentId,
    error
  );

  // Determine error type and response
  let statusCode = 500;
  let errorMessage = 'Internal server error';
  let errorCode = 'INTERNAL_ERROR';

  if (error.name === 'ValidationError') {
    statusCode = 400;
    errorMessage = error.message;
    errorCode = 'VALIDATION_ERROR';
  } else if (error.name === 'UnauthorizedError') {
    statusCode = 401;
    errorMessage = 'Unauthorized';
    errorCode = 'UNAUTHORIZED';
  } else if (error.status) {
    statusCode = error.status;
    errorMessage = error.message;
  }

  // Send error response
  res.status(statusCode).json({
    success: false,
    error: errorMessage,
    code: errorCode,
    ...(process.env.NODE_ENV === 'development' && {
      stack: error.stack,
      details: error,
    }),
  });
}

/**
 * 404 Not Found handler
 */
export function notFoundHandler(req: Request, res: Response) {
  Logger.warn(`404 Not Found: ${req.method} ${req.path}`, req.departmentId);
  
  res.status(404).json({
    success: false,
    error: 'Endpoint not found',
    code: 'NOT_FOUND',
    path: req.path,
  });
}
