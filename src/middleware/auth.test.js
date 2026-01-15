/**
 * Unit tests for Authentication Middleware
 */

const jwt = require('jsonwebtoken');
const { authenticateToken, requireAdmin } = require('./auth');

// Mock environment variable
process.env.JWT_SECRET = 'test-secret-key';

describe('Authentication Middleware', () => {
  let req, res, next;

  beforeEach(() => {
    // Reset mocks before each test
    req = {
      headers: {}
    };
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis()
    };
    next = jest.fn();
  });

  describe('authenticateToken', () => {
    it('should authenticate with valid token and attach user to request', () => {
      const payload = { id: '123', email: 'test@example.com', role: 'member' };
      const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '1h' });
      
      req.headers['authorization'] = `Bearer ${token}`;
      
      authenticateToken(req, res, next);
      
      expect(next).toHaveBeenCalled();
      expect(req.user).toBeDefined();
      expect(req.user.id).toBe('123');
      expect(req.user.email).toBe('test@example.com');
      expect(req.user.role).toBe('member');
    });

    it('should return 401 when no token is provided', () => {
      authenticateToken(req, res, next);
      
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({
        error: {
          message: 'Access token is required',
          code: 'MISSING_TOKEN'
        }
      });
      expect(next).not.toHaveBeenCalled();
    });

    it('should return 401 when authorization header is malformed', () => {
      req.headers['authorization'] = 'InvalidFormat';
      
      authenticateToken(req, res, next);
      
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({
        error: {
          message: 'Access token is required',
          code: 'MISSING_TOKEN'
        }
      });
      expect(next).not.toHaveBeenCalled();
    });

    it('should return 401 when token is expired', () => {
      const payload = { id: '123', email: 'test@example.com' };
      const expiredToken = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '-1h' });
      
      req.headers['authorization'] = `Bearer ${expiredToken}`;
      
      authenticateToken(req, res, next);
      
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({
        error: {
          message: 'Access token has expired',
          code: 'TOKEN_EXPIRED'
        }
      });
      expect(next).not.toHaveBeenCalled();
    });

    it('should return 401 when token signature is invalid', () => {
      const payload = { id: '123', email: 'test@example.com' };
      const invalidToken = jwt.sign(payload, 'wrong-secret');
      
      req.headers['authorization'] = `Bearer ${invalidToken}`;
      
      authenticateToken(req, res, next);
      
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({
        error: {
          message: 'Invalid access token',
          code: 'INVALID_TOKEN'
        }
      });
      expect(next).not.toHaveBeenCalled();
    });

    it('should return 401 when token is malformed', () => {
      req.headers['authorization'] = 'Bearer invalid.token.here';
      
      authenticateToken(req, res, next);
      
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({
        error: {
          message: 'Invalid access token',
          code: 'INVALID_TOKEN'
        }
      });
      expect(next).not.toHaveBeenCalled();
    });

    it('should handle tokens with admin role', () => {
      const payload = { id: 'admin-123', username: 'admin', role: 'admin' };
      const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '1h' });
      
      req.headers['authorization'] = `Bearer ${token}`;
      
      authenticateToken(req, res, next);
      
      expect(next).toHaveBeenCalled();
      expect(req.user).toBeDefined();
      expect(req.user.role).toBe('admin');
    });

    it('should handle authorization header with lowercase bearer', () => {
      const payload = { id: '123', email: 'test@example.com' };
      const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '1h' });
      
      req.headers['authorization'] = `bearer ${token}`;
      
      authenticateToken(req, res, next);
      
      expect(next).toHaveBeenCalled();
      expect(req.user).toBeDefined();
    });
  });

  describe('requireAdmin', () => {
    it('should allow request when user has admin role', () => {
      req.user = { id: 'admin-123', username: 'admin', role: 'admin' };
      
      requireAdmin(req, res, next);
      
      expect(next).toHaveBeenCalled();
      expect(res.status).not.toHaveBeenCalled();
      expect(res.json).not.toHaveBeenCalled();
    });

    it('should return 403 when user has member role', () => {
      req.user = { id: '123', email: 'member@example.com', role: 'member' };
      
      requireAdmin(req, res, next);
      
      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith({
        error: {
          message: 'Insufficient permissions. Admin access required',
          code: 'INSUFFICIENT_PERMISSIONS'
        }
      });
      expect(next).not.toHaveBeenCalled();
    });

    it('should return 403 when user has no role', () => {
      req.user = { id: '123', email: 'user@example.com' };
      
      requireAdmin(req, res, next);
      
      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith({
        error: {
          message: 'Insufficient permissions. Admin access required',
          code: 'INSUFFICIENT_PERMISSIONS'
        }
      });
      expect(next).not.toHaveBeenCalled();
    });

    it('should return 401 when req.user is not set', () => {
      // req.user is undefined (authenticateToken was not called)
      
      requireAdmin(req, res, next);
      
      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({
        error: {
          message: 'Authentication required',
          code: 'AUTHENTICATION_REQUIRED'
        }
      });
      expect(next).not.toHaveBeenCalled();
    });

    it('should return 403 when user role is not exactly "admin"', () => {
      req.user = { id: '123', email: 'user@example.com', role: 'administrator' };
      
      requireAdmin(req, res, next);
      
      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith({
        error: {
          message: 'Insufficient permissions. Admin access required',
          code: 'INSUFFICIENT_PERMISSIONS'
        }
      });
      expect(next).not.toHaveBeenCalled();
    });

    it('should return 403 when user role is empty string', () => {
      req.user = { id: '123', email: 'user@example.com', role: '' };
      
      requireAdmin(req, res, next);
      
      expect(res.status).toHaveBeenCalledWith(403);
      expect(res.json).toHaveBeenCalledWith({
        error: {
          message: 'Insufficient permissions. Admin access required',
          code: 'INSUFFICIENT_PERMISSIONS'
        }
      });
      expect(next).not.toHaveBeenCalled();
    });
  });
});
