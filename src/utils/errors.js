/**
 * Custom error classes for centralized error handling
 * Provides consistent error responses across the application
 */

/**
 * Base application error class
 * All custom errors extend from this class
 */
class AppError extends Error {
  constructor(message, statusCode, code, details = {}) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Validation Error (400)
 * Used for invalid input format, missing required fields, business rule violations
 */
class ValidationError extends AppError {
  constructor(message, details = {}) {
    super(message, 400, 'VALIDATION_ERROR', details);
  }
}

/**
 * Authentication Error (401)
 * Used for missing token, invalid token, expired token
 */
class AuthenticationError extends AppError {
  constructor(message = 'Authentication required', details = {}) {
    super(message, 401, 'AUTHENTICATION_ERROR', details);
  }
}

/**
 * Authorization Error (403)
 * Used for insufficient permissions, member attempting admin operations
 */
class AuthorizationError extends AppError {
  constructor(message = 'Insufficient permissions', details = {}) {
    super(message, 403, 'AUTHORIZATION_ERROR', details);
  }
}

/**
 * Not Found Error (404)
 * Used for resource doesn't exist, invalid ID references
 */
class NotFoundError extends AppError {
  constructor(message = 'Resource not found', details = {}) {
    super(message, 404, 'NOT_FOUND', details);
  }
}

/**
 * Conflict Error (409)
 * Used for duplicate email/national ID, active loan exists, invalid status transitions
 */
class ConflictError extends AppError {
  constructor(message, details = {}) {
    super(message, 409, 'CONFLICT_ERROR', details);
  }
}

/**
 * Server Error (500)
 * Used for database connection failures, unexpected exceptions
 */
class ServerError extends AppError {
  constructor(message = 'Internal server error', details = {}) {
    super(message, 500, 'INTERNAL_ERROR', details);
  }
}

/**
 * Format error response for consistent API responses
 * @param {Error} err - The error object
 * @returns {Object} Formatted error response
 */
const formatErrorResponse = (err) => {
  return {
    error: {
      message: err.message || 'An unexpected error occurred',
      code: err.code || 'INTERNAL_ERROR',
      details: err.details || {},
    },
  };
};

/**
 * Global error handler middleware
 * Catches all errors and returns consistent JSON responses
 */
const errorHandler = (err, req, res, next) => {
  // Log error for debugging (in production, use proper logging)
  if (process.env.NODE_ENV !== 'test') {
    console.error('Error:', {
      message: err.message,
      code: err.code,
      statusCode: err.statusCode,
      stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
    });
  }

  // Handle express-validator errors
  if (err.array && typeof err.array === 'function') {
    const validationErrors = err.array();
    return res.status(400).json({
      error: {
        message: 'Validation failed',
        code: 'VALIDATION_ERROR',
        details: { errors: validationErrors },
      },
    });
  }

  // Handle known operational errors
  if (err instanceof AppError) {
    return res.status(err.statusCode).json(formatErrorResponse(err));
  }

  // Handle JWT errors
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({
      error: {
        message: 'Invalid token',
        code: 'AUTHENTICATION_ERROR',
        details: {},
      },
    });
  }

  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({
      error: {
        message: 'Token expired',
        code: 'AUTHENTICATION_ERROR',
        details: {},
      },
    });
  }

  // Handle PostgreSQL unique constraint violations
  if (err.code === '23505') {
    return res.status(409).json({
      error: {
        message: 'Resource already exists',
        code: 'CONFLICT_ERROR',
        details: { constraint: err.constraint },
      },
    });
  }

  // Handle PostgreSQL foreign key violations
  if (err.code === '23503') {
    return res.status(400).json({
      error: {
        message: 'Referenced resource does not exist',
        code: 'VALIDATION_ERROR',
        details: { constraint: err.constraint },
      },
    });
  }

  // Handle unknown errors (don't expose internal details in production)
  const statusCode = err.statusCode || 500;
  const message = process.env.NODE_ENV === 'production' 
    ? 'Internal server error' 
    : err.message || 'Internal server error';

  return res.status(statusCode).json({
    error: {
      message,
      code: 'INTERNAL_ERROR',
      details: {},
    },
  });
};

/**
 * Async handler wrapper to catch errors in async route handlers
 * @param {Function} fn - Async route handler function
 * @returns {Function} Wrapped function that catches errors
 */
const asyncHandler = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

/**
 * Not found handler for undefined routes
 */
const notFoundHandler = (req, res) => {
  res.status(404).json({
    error: {
      message: 'Route not found',
      code: 'NOT_FOUND',
      details: { path: req.originalUrl, method: req.method },
    },
  });
};

module.exports = {
  AppError,
  ValidationError,
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  ConflictError,
  ServerError,
  formatErrorResponse,
  errorHandler,
  asyncHandler,
  notFoundHandler,
};
