const { query, getClient } = require('../config/database');

/**
 * Member Model
 * Handles all database operations for members table
 * Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 3.1, 3.2, 10.1, 10.2, 10.3
 */

class Member {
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
   * Validate required fields for member creation
   * @param {Object} memberData - Member data to validate
   * @returns {Object} - { valid: boolean, errors: string[] }
   */
  static validateMemberData(memberData) {
    const errors = [];
    const requiredFields = ['name', 'email', 'phone', 'national_id', 'password_hash'];

    // Check required fields
    requiredFields.forEach(field => {
      if (!memberData[field] || memberData[field].toString().trim() === '') {
        errors.push(`${field} is required`);
      }
    });

    // Validate email format
    if (memberData.email && !this.isValidEmail(memberData.email)) {
      errors.push('Invalid email format');
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Create a new member
   * Requirements: 1.1, 1.2, 1.3
   * @param {Object} memberData - Member information
   * @returns {Promise<Object>} - Created member record
   */
  static async create(memberData) {
    // Validate input
    const validation = this.validateMemberData(memberData);
    if (!validation.valid) {
      throw new Error(`Validation failed: ${validation.errors.join(', ')}`);
    }

    // Check for duplicate email
    const existingEmail = await this.findByEmail(memberData.email);
    if (existingEmail) {
      throw new Error('Email already exists');
    }

    // Check for duplicate national ID
    const existingNationalId = await this.findByNationalId(memberData.national_id);
    if (existingNationalId) {
      throw new Error('National ID already exists');
    }

    const sql = `
      INSERT INTO members (
        name, 
        email, 
        phone, 
        national_id, 
        address, 
        password_hash,
        membership_start_date,
        membership_status,
        total_contributions,
        current_savings_balance
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING *
    `;

    const values = [
      memberData.name,
      memberData.email,
      memberData.phone,
      memberData.national_id,
      memberData.address || null,
      memberData.password_hash,
      memberData.membership_start_date || new Date(),
      'pending', // Default status
      0.00, // Initial total contributions
      0.00  // Initial savings balance
    ];

    const result = await query(sql, values);
    return result.rows[0];
  }

  /**
   * Find member by ID
   * Requirements: 3.1, 10.2
   * @param {string} id - Member UUID
   * @returns {Promise<Object|null>} - Member record or null
   */
  static async findById(id) {
    const sql = 'SELECT * FROM members WHERE id = $1';
    const result = await query(sql, [id]);
    return result.rows[0] || null;
  }

  /**
   * Find member by email
   * Requirements: 1.4, 2.1
   * @param {string} email - Member email address
   * @returns {Promise<Object|null>} - Member record or null
   */
  static async findByEmail(email) {
    const sql = 'SELECT * FROM members WHERE email = $1';
    const result = await query(sql, [email]);
    return result.rows[0] || null;
  }

  /**
   * Find member by national ID
   * Requirements: 1.4
   * @param {string} nationalId - Member national ID
   * @returns {Promise<Object|null>} - Member record or null
   */
  static async findByNationalId(nationalId) {
    const sql = 'SELECT * FROM members WHERE national_id = $1';
    const result = await query(sql, [nationalId]);
    return result.rows[0] || null;
  }

  /**
   * Update member information
   * Requirements: 3.2
   * @param {string} id - Member UUID
   * @param {Object} updates - Fields to update
   * @returns {Promise<Object>} - Updated member record
   */
  static async update(id, updates) {
    // Protected fields that cannot be updated directly
    const protectedFields = [
      'id',
      'membership_status',
      'total_contributions',
      'current_savings_balance',
      'created_at',
      'updated_at',
      'approval_date'
    ];

    // Filter out protected fields
    const allowedUpdates = {};
    Object.keys(updates).forEach(key => {
      if (!protectedFields.includes(key)) {
        allowedUpdates[key] = updates[key];
      }
    });

    // Validate email if being updated
    if (allowedUpdates.email) {
      if (!this.isValidEmail(allowedUpdates.email)) {
        throw new Error('Invalid email format');
      }

      // Check for duplicate email (excluding current member)
      const existingEmail = await this.findByEmail(allowedUpdates.email);
      if (existingEmail && existingEmail.id !== id) {
        throw new Error('Email already exists');
      }
    }

    // Validate national_id if being updated
    if (allowedUpdates.national_id) {
      const existingNationalId = await this.findByNationalId(allowedUpdates.national_id);
      if (existingNationalId && existingNationalId.id !== id) {
        throw new Error('National ID already exists');
      }
    }

    if (Object.keys(allowedUpdates).length === 0) {
      // No valid fields to update, return current record
      return await this.findById(id);
    }

    // Build dynamic SQL query
    const fields = Object.keys(allowedUpdates);
    const setClause = fields.map((field, index) => `${field} = $${index + 2}`).join(', ');
    const values = [id, ...fields.map(field => allowedUpdates[field])];

    const sql = `
      UPDATE members 
      SET ${setClause}
      WHERE id = $1
      RETURNING *
    `;

    const result = await query(sql, values);
    
    if (result.rows.length === 0) {
      throw new Error('Member not found');
    }

    return result.rows[0];
  }

  /**
   * Update member status
   * Requirements: 10.3
   * @param {string} id - Member UUID
   * @param {string} status - New status (pending, active, suspended)
   * @returns {Promise<Object>} - Updated member record
   */
  static async updateStatus(id, status) {
    const validStatuses = ['pending', 'active', 'suspended'];
    
    if (!validStatuses.includes(status)) {
      throw new Error(`Invalid status. Must be one of: ${validStatuses.join(', ')}`);
    }

    // If changing to active, set approval_date
    const approvalDate = status === 'active' ? new Date() : null;

    const sql = `
      UPDATE members 
      SET membership_status = $1,
          approval_date = COALESCE(approval_date, $2)
      WHERE id = $3
      RETURNING *
    `;

    const result = await query(sql, [status, approvalDate, id]);
    
    if (result.rows.length === 0) {
      throw new Error('Member not found');
    }

    return result.rows[0];
  }

  /**
   * Update member financial totals
   * Requirements: 4.2
   * @param {string} id - Member UUID
   * @param {number} totalContributions - New total contributions
   * @param {number} savingsBalance - New savings balance
   * @returns {Promise<Object>} - Updated member record
   */
  static async updateFinancials(id, totalContributions, savingsBalance) {
    if (totalContributions < 0 || savingsBalance < 0) {
      throw new Error('Financial values cannot be negative');
    }

    const sql = `
      UPDATE members 
      SET total_contributions = $1,
          current_savings_balance = $2
      WHERE id = $3
      RETURNING *
    `;

    const result = await query(sql, [totalContributions, savingsBalance, id]);
    
    if (result.rows.length === 0) {
      throw new Error('Member not found');
    }

    return result.rows[0];
  }

  /**
   * Find all members with optional filters
   * Requirements: 10.1
   * @param {Object} filters - Optional filters (status, limit, offset)
   * @returns {Promise<Array>} - Array of member records
   */
  static async findAll(filters = {}) {
    let sql = 'SELECT * FROM members';
    const conditions = [];
    const values = [];
    let paramCount = 1;

    // Apply status filter
    if (filters.status) {
      conditions.push(`membership_status = $${paramCount}`);
      values.push(filters.status);
      paramCount++;
    }

    // Apply date range filter
    if (filters.startDate) {
      conditions.push(`membership_start_date >= $${paramCount}`);
      values.push(filters.startDate);
      paramCount++;
    }

    if (filters.endDate) {
      conditions.push(`membership_start_date <= $${paramCount}`);
      values.push(filters.endDate);
      paramCount++;
    }

    // Add WHERE clause if conditions exist
    if (conditions.length > 0) {
      sql += ' WHERE ' + conditions.join(' AND ');
    }

    // Add ordering
    sql += ' ORDER BY created_at DESC';

    // Add pagination
    if (filters.limit) {
      sql += ` LIMIT $${paramCount}`;
      values.push(filters.limit);
      paramCount++;
    }

    if (filters.offset) {
      sql += ` OFFSET $${paramCount}`;
      values.push(filters.offset);
    }

    const result = await query(sql, values);
    return result.rows;
  }
}

module.exports = Member;
