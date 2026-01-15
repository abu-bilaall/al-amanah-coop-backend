const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const Member = require('../models/Member');
const AdminUser = require('../models/AdminUser');

/**
 * Authentication Controller
 * Handles member registration, login, and admin login
 * Requirements: 1.1, 1.2, 1.3, 2.1, 2.2, 14.1
 */

/**
 * Register a new member
 * Requirements: 1.1, 1.2, 1.3
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const register = async (req, res) => {
  try {
    const { name, email, phone, national_id, address, password } = req.body;

    // Validate required fields
    if (!name || !email || !phone || !national_id || !password) {
      return res.status(400).json({
        error: {
          message: 'Missing required fields: name, email, phone, national_id, password',
          code: 'MISSING_REQUIRED_FIELDS'
        }
      });
    }

    // Hash password
    const saltRounds = 10;
    const password_hash = await bcrypt.hash(password, saltRounds);

    // Create member with pending status
    const memberData = {
      name,
      email,
      phone,
      national_id,
      address,
      password_hash,
      membership_start_date: new Date()
    };

    const member = await Member.create(memberData);

    // Remove password hash from response
    const { password_hash: _, ...memberResponse } = member;

    return res.status(201).json({
      message: 'Registration successful. Your account is pending approval.',
      member: memberResponse
    });

  } catch (error) {
    // Handle duplicate email/national_id errors
    if (error.message.includes('Email already exists')) {
      return res.status(409).json({
        error: {
          message: 'Email already exists',
          code: 'DUPLICATE_EMAIL'
        }
      });
    }

    if (error.message.includes('National ID already exists')) {
      return res.status(409).json({
        error: {
          message: 'National ID already exists',
          code: 'DUPLICATE_NATIONAL_ID'
        }
      });
    }

    // Handle validation errors
    if (error.message.includes('Validation failed')) {
      return res.status(400).json({
        error: {
          message: error.message,
          code: 'VALIDATION_ERROR'
        }
      });
    }

    // Generic server error
    console.error('Registration error:', error);
    return res.status(500).json({
      error: {
        message: 'An error occurred during registration',
        code: 'REGISTRATION_ERROR'
      }
    });
  }
};

/**
 * Login a member
 * Requirements: 2.1, 2.2
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Validate required fields
    if (!email || !password) {
      return res.status(400).json({
        error: {
          message: 'Email and password are required',
          code: 'MISSING_CREDENTIALS'
        }
      });
    }

    // Find member by email
    const member = await Member.findByEmail(email);

    if (!member) {
      return res.status(401).json({
        error: {
          message: 'Invalid credentials',
          code: 'INVALID_CREDENTIALS'
        }
      });
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, member.password_hash);

    if (!isPasswordValid) {
      return res.status(401).json({
        error: {
          message: 'Invalid credentials',
          code: 'INVALID_CREDENTIALS'
        }
      });
    }

    // Generate JWT token
    const tokenPayload = {
      id: member.id,
      email: member.email,
      role: 'member',
      status: member.membership_status
    };

    const token = jwt.sign(
      tokenPayload,
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRATION || '24h' }
    );

    // Remove password hash from response
    const { password_hash: _, ...memberResponse } = member;

    return res.status(200).json({
      message: 'Login successful',
      token,
      member: memberResponse
    });

  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({
      error: {
        message: 'An error occurred during login',
        code: 'LOGIN_ERROR'
      }
    });
  }
};

/**
 * Login an admin user
 * Requirements: 14.1
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const adminLogin = async (req, res) => {
  try {
    const { username, password } = req.body;

    // Validate required fields
    if (!username || !password) {
      return res.status(400).json({
        error: {
          message: 'Username and password are required',
          code: 'MISSING_CREDENTIALS'
        }
      });
    }

    // Find admin by username
    const admin = await AdminUser.findByUsername(username);

    if (!admin) {
      return res.status(401).json({
        error: {
          message: 'Invalid credentials',
          code: 'INVALID_CREDENTIALS'
        }
      });
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, admin.password_hash);

    if (!isPasswordValid) {
      return res.status(401).json({
        error: {
          message: 'Invalid credentials',
          code: 'INVALID_CREDENTIALS'
        }
      });
    }

    // Generate JWT token with admin role
    const tokenPayload = {
      id: admin.id,
      username: admin.username,
      email: admin.email,
      role: 'admin'
    };

    const token = jwt.sign(
      tokenPayload,
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRATION || '24h' }
    );

    // Remove password hash from response
    const { password_hash: _, ...adminResponse } = admin;

    return res.status(200).json({
      message: 'Admin login successful',
      token,
      admin: adminResponse
    });

  } catch (error) {
    console.error('Admin login error:', error);
    return res.status(500).json({
      error: {
        message: 'An error occurred during admin login',
        code: 'ADMIN_LOGIN_ERROR'
      }
    });
  }
};

module.exports = {
  register,
  login,
  adminLogin
};
