const { query } = require('../config/database');

/**
 * AdminUser Model
 * Handles all database operations for admin_users table
 * Requirements: 14.1
 */

class AdminUser {
  /**
   * Validate email format
   * @param {string} email - Email address to validate
   * @returns {boolean} - True if valid email format
   */
  static isValidEmail(email) {
    const emailRegex = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
    return emailRegex.test(email);
  }

  /**
   * Validate required fields for admin user creation
   * @param {Object} adminData - Admin user data to validate
   * @returns {Object} - { valid: boolean, errors: string[] }
   */
  static validateAdminData(adminData) {
    const errors = [];
    const requiredFields = ['username', 'email', 'password_hash'];

    // Check required fields
    requiredFields.forEach(field => {
      if (!adminData[field] || adminData[field].toString().trim() === '') {
        errors.push(`${field} is required`);
      }
    });

    // Validate email format
    if (adminData.email && !this.isValidEmail(adminData.email)) {
      errors.push('Invalid email format');
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Create a new admin user
   * Requirements: 14.1
   * @param {Object} adminData - Admin user information
   * @returns {Promise<Object>} - Created admin user record
   */
  static async create(adminData) {
    // Validate input
    const validation = this.validateAdminData(adminData);
    if (!validation.valid) {
      throw new Error(`Validation failed: ${validation.errors.join(', ')}`);
    }

    // Check for duplicate username
    const existingUsername = await this.findByUsername(adminData.username);
    if (existingUsername) {
      throw new Error('Username already exists');
    }

    // Check for duplicate email
    const existingEmail = await this.findByEmail(adminData.email);
    if (existingEmail) {
      throw new Error('Email already exists');
    }

    const sql = `
      INSERT INTO admin_users (
        username,
        email,
        password_hash,
        role
      )
      VALUES ($1, $2, $3, $4)
      RETURNING *
    `;

    const values = [
      adminData.username,
      adminData.email,
      adminData.password_hash,
      adminData.role || 'admin' // Default role
    ];

    const result = await query(sql, values);
    return result.rows[0];
  }

  /**
   * Find admin user by ID
   * Requirements: 14.1
   * @param {string} id - Admin user UUID
   * @returns {Promise<Object|null>} - Admin user record or null
   */
  static async findById(id) {
    const sql = 'SELECT * FROM admin_users WHERE id = $1';
    const result = await query(sql, [id]);
    return result.rows[0] || null;
  }

  /**
   * Find admin user by username
   * Requirements: 14.1
   * @param {string} username - Admin username
   * @returns {Promise<Object|null>} - Admin user record or null
   */
  static async findByUsername(username) {
    const sql = 'SELECT * FROM admin_users WHERE username = $1';
    const result = await query(sql, [username]);
    return result.rows[0] || null;
  }

  /**
   * Find admin user by email
   * Requirements: 14.1
   * @param {string} email - Admin email address
   * @returns {Promise<Object|null>} - Admin user record or null
   */
  static async findByEmail(email) {
    const sql = 'SELECT * FROM admin_users WHERE email = $1';
    const result = await query(sql, [email]);
    return result.rows[0] || null;
  }
}

module.exports = AdminUser;
