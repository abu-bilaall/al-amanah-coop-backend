const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { register, login, adminLogin } = require('./authController');
const Member = require('../models/Member');
const AdminUser = require('../models/AdminUser');

// Mock the models
jest.mock('../models/Member');
jest.mock('../models/AdminUser');
jest.mock('bcrypt');
jest.mock('jsonwebtoken');

describe('Auth Controller', () => {
  let req, res;

  beforeEach(() => {
    req = {
      body: {}
    };
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis()
    };
    jest.clearAllMocks();
  });

  describe('register', () => {
    it('should register a new member successfully', async () => {
      req.body = {
        name: 'John Doe',
        email: 'john@example.com',
        phone: '+1234567890',
        national_id: 'NAT123456',
        address: '123 Main St',
        password: 'Password123'
      };

      const hashedPassword = 'hashed_password';
      bcrypt.hash.mockResolvedValue(hashedPassword);

      const mockMember = {
        id: '123',
        name: 'John Doe',
        email: 'john@example.com',
        phone: '+1234567890',
        national_id: 'NAT123456',
        address: '123 Main St',
        password_hash: hashedPassword,
        membership_status: 'pending',
        total_contributions: 0,
        current_savings_balance: 0
      };

      Member.create.mockResolvedValue(mockMember);

      await register(req, res);

      expect(bcrypt.hash).toHaveBeenCalledWith('Password123', 10);
      expect(Member.create).toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Registration successful. Your account is pending approval.',
        member: expect.not.objectContaining({ password_hash: expect.anything() })
      });
    });

    it('should return 400 when required fields are missing', async () => {
      req.body = {
        name: 'John Doe',
        email: 'john@example.com'
        // Missing phone, national_id, password
      };

      await register(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        error: {
          message: 'Missing required fields: name, email, phone, national_id, password',
          code: 'MISSING_REQUIRED_FIELDS'
        }
      });
    });

    it('should return 409 when email already exists', async () => {
      req.body = {
        name: 'John Doe',
        email: 'john@example.com',
        phone: '+1234567890',
        national_id: 'NAT123456',
        password: 'Password123'
      };

      bcrypt.hash.mockResolvedValue('hashed_password');
      Member.create.mockRejectedValue(new Error('Email already exists'));

      await register(req, res);

      expect(res.status).toHaveBeenCalledWith(409);
      expect(res.json).toHaveBeenCalledWith({
        error: {
          message: 'Email already exists',
          code: 'DUPLICATE_EMAIL'
        }
      });
    });

    it('should return 409 when national ID already exists', async () => {
      req.body = {
        name: 'John Doe',
        email: 'john@example.com',
        phone: '+1234567890',
        national_id: 'NAT123456',
        password: 'Password123'
      };

      bcrypt.hash.mockResolvedValue('hashed_password');
      Member.create.mockRejectedValue(new Error('National ID already exists'));

      await register(req, res);

      expect(res.status).toHaveBeenCalledWith(409);
      expect(res.json).toHaveBeenCalledWith({
        error: {
          message: 'National ID already exists',
          code: 'DUPLICATE_NATIONAL_ID'
        }
      });
    });
  });

  describe('login', () => {
    it('should login member with valid credentials', async () => {
      req.body = {
        email: 'john@example.com',
        password: 'Password123'
      };

      const mockMember = {
        id: '123',
        email: 'john@example.com',
        password_hash: 'hashed_password',
        membership_status: 'active',
        name: 'John Doe'
      };

      Member.findByEmail.mockResolvedValue(mockMember);
      bcrypt.compare.mockResolvedValue(true);
      jwt.sign.mockReturnValue('mock_token');

      await login(req, res);

      expect(Member.findByEmail).toHaveBeenCalledWith('john@example.com');
      expect(bcrypt.compare).toHaveBeenCalledWith('Password123', 'hashed_password');
      expect(jwt.sign).toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Login successful',
        token: 'mock_token',
        member: expect.not.objectContaining({ password_hash: expect.anything() })
      });
    });

    it('should return 400 when credentials are missing', async () => {
      req.body = {
        email: 'john@example.com'
        // Missing password
      };

      await login(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        error: {
          message: 'Email and password are required',
          code: 'MISSING_CREDENTIALS'
        }
      });
    });

    it('should return 401 when member not found', async () => {
      req.body = {
        email: 'nonexistent@example.com',
        password: 'Password123'
      };

      Member.findByEmail.mockResolvedValue(null);

      await login(req, res);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({
        error: {
          message: 'Invalid credentials',
          code: 'INVALID_CREDENTIALS'
        }
      });
    });

    it('should return 401 when password is incorrect', async () => {
      req.body = {
        email: 'john@example.com',
        password: 'WrongPassword'
      };

      const mockMember = {
        id: '123',
        email: 'john@example.com',
        password_hash: 'hashed_password'
      };

      Member.findByEmail.mockResolvedValue(mockMember);
      bcrypt.compare.mockResolvedValue(false);

      await login(req, res);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({
        error: {
          message: 'Invalid credentials',
          code: 'INVALID_CREDENTIALS'
        }
      });
    });
  });

  describe('adminLogin', () => {
    it('should login admin with valid credentials', async () => {
      req.body = {
        username: 'admin',
        password: 'AdminPass123'
      };

      const mockAdmin = {
        id: '456',
        username: 'admin',
        email: 'admin@example.com',
        password_hash: 'hashed_admin_password',
        role: 'admin'
      };

      AdminUser.findByUsername.mockResolvedValue(mockAdmin);
      bcrypt.compare.mockResolvedValue(true);
      jwt.sign.mockReturnValue('mock_admin_token');

      await adminLogin(req, res);

      expect(AdminUser.findByUsername).toHaveBeenCalledWith('admin');
      expect(bcrypt.compare).toHaveBeenCalledWith('AdminPass123', 'hashed_admin_password');
      expect(jwt.sign).toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        message: 'Admin login successful',
        token: 'mock_admin_token',
        admin: expect.not.objectContaining({ password_hash: expect.anything() })
      });
    });

    it('should return 400 when credentials are missing', async () => {
      req.body = {
        username: 'admin'
        // Missing password
      };

      await adminLogin(req, res);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        error: {
          message: 'Username and password are required',
          code: 'MISSING_CREDENTIALS'
        }
      });
    });

    it('should return 401 when admin not found', async () => {
      req.body = {
        username: 'nonexistent',
        password: 'Password123'
      };

      AdminUser.findByUsername.mockResolvedValue(null);

      await adminLogin(req, res);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({
        error: {
          message: 'Invalid credentials',
          code: 'INVALID_CREDENTIALS'
        }
      });
    });

    it('should return 401 when password is incorrect', async () => {
      req.body = {
        username: 'admin',
        password: 'WrongPassword'
      };

      const mockAdmin = {
        id: '456',
        username: 'admin',
        password_hash: 'hashed_admin_password'
      };

      AdminUser.findByUsername.mockResolvedValue(mockAdmin);
      bcrypt.compare.mockResolvedValue(false);

      await adminLogin(req, res);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(res.json).toHaveBeenCalledWith({
        error: {
          message: 'Invalid credentials',
          code: 'INVALID_CREDENTIALS'
        }
      });
    });
  });
});
