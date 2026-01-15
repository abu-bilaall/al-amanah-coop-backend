const jwt = require('jsonwebtoken');

/**
 * Authentication middleware to verify JWT tokens
 * Extracts token from Authorization header, verifies it, and attaches user to request
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 */
const authenticateToken = (req, res, next) => {
  // Extract token from Authorization header
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Format: "Bearer TOKEN"

  // Return 401 if no token provided
  if (!token) {
    return res.status(401).json({
      error: {
        message: 'Access token is required',
        code: 'MISSING_TOKEN'
      }
    });
  }

  // Verify token
  jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
    if (err) {
      // Handle different JWT errors
      if (err.name === 'TokenExpiredError') {
        return res.status(401).json({
          error: {
            message: 'Access token has expired',
            code: 'TOKEN_EXPIRED'
          }
        });
      }
      
      if (err.name === 'JsonWebTokenError') {
        return res.status(401).json({
          error: {
            message: 'Invalid access token',
            code: 'INVALID_TOKEN'
          }
        });
      }

      // Generic token verification error
      return res.status(401).json({
        error: {
          message: 'Token verification failed',
          code: 'TOKEN_VERIFICATION_FAILED'
        }
      });
    }

    // Attach decoded user information to request object
    req.user = decoded;
    next();
  });
};

/**
 * Authorization middleware to check if user has admin role
 * Must be used after authenticateToken middleware
 * 
 * @param {Object} req - Express request object (must have req.user from authenticateToken)
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 */
const requireAdmin = (req, res, next) => {
  // Check if user object exists (should be set by authenticateToken)
  if (!req.user) {
    return res.status(401).json({
      error: {
        message: 'Authentication required',
        code: 'AUTHENTICATION_REQUIRED'
      }
    });
  }

  // Check if user has admin role
  if (req.user.role !== 'admin') {
    return res.status(403).json({
      error: {
        message: 'Insufficient permissions. Admin access required',
        code: 'INSUFFICIENT_PERMISSIONS'
      }
    });
  }

  // User is admin, proceed to next middleware/controller
  next();
};

module.exports = {
  authenticateToken,
  requireAdmin
};
