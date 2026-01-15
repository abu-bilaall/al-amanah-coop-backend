const { query, getClient } = require('../config/database');

/**
 * Loan Model
 * Handles all database operations for loans table
 * Requirements: 6.1, 6.5, 6.6, 7.1, 7.2, 11.1, 11.4, 11.5, 11.6
 */

class Loan {
  /**
   * Validate loan data
   * @param {Object} loanData - Loan data to validate
   * @returns {Object} - { valid: boolean, errors: string[] }
   */
  static validateLoanData(loanData) {
    const errors = [];

    // Validate requested amount
    if (!loanData.requested_amount) {
      errors.push('requested_amount is required');
    } else if (typeof loanData.requested_amount !== 'number' || loanData.requested_amount <= 0) {
      errors.push('requested_amount must be a positive number greater than zero');
    }

    // Validate member_id
    if (!loanData.member_id) {
      errors.push('member_id is required');
    }

    // Validate loan_purpose
    if (!loanData.loan_purpose || loanData.loan_purpose.trim() === '') {
      errors.push('loan_purpose is required');
    }

    // Validate tenure if provided
    if (loanData.tenure_months !== undefined && loanData.tenure_months !== null) {
      const validTenures = [6, 12, 24];
      if (!validTenures.includes(loanData.tenure_months)) {
        errors.push('tenure_months must be one of: 6, 12, or 24');
      }
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Create a new loan application
   * Requirements: 6.1, 6.5
   * @param {Object} loanData - Loan application information
   * @returns {Promise<Object>} - Created loan record
   */
  static async create(loanData) {
    // Validate input
    const validation = this.validateLoanData(loanData);
    if (!validation.valid) {
      throw new Error(`Validation failed: ${validation.errors.join(', ')}`);
    }

    const sql = `
      INSERT INTO loans (
        member_id,
        requested_amount,
        loan_purpose,
        application_date,
        status,
        tenure_months
      )
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `;

    const values = [
      loanData.member_id,
      loanData.requested_amount,
      loanData.loan_purpose,
      loanData.application_date || new Date(),
      'pending', // Default status
      loanData.tenure_months || null
    ];

    const result = await query(sql, values);
    return result.rows[0];
  }

  /**
   * Find loan by ID
   * Requirements: 7.1, 7.2
   * @param {string} id - Loan UUID
   * @returns {Promise<Object|null>} - Loan record or null
   */
  static async findById(id) {
    const sql = 'SELECT * FROM loans WHERE id = $1';
    const result = await query(sql, [id]);
    return result.rows[0] || null;
  }

  /**
   * Find all loans for a specific member
   * Requirements: 7.1
   * @param {string} memberId - Member UUID
   * @returns {Promise<Array>} - Array of loan records
   */
  static async findByMemberId(memberId) {
    const sql = `
      SELECT * FROM loans
      WHERE member_id = $1
      ORDER BY application_date DESC, created_at DESC
    `;

    const result = await query(sql, [memberId]);
    return result.rows;
  }

  /**
   * Find active loan for a member
   * Requirements: 6.6
   * @param {string} memberId - Member UUID
   * @returns {Promise<Object|null>} - Active loan record or null
   */
  static async findActiveLoan(memberId) {
    const sql = `
      SELECT * FROM loans
      WHERE member_id = $1 AND status = 'active'
      LIMIT 1
    `;

    const result = await query(sql, [memberId]);
    return result.rows[0] || null;
  }

  /**
   * Update loan information
   * Requirements: 11.5, 11.6
   * @param {string} id - Loan UUID
   * @param {Object} updates - Fields to update
   * @returns {Promise<Object>} - Updated loan record
   */
  static async update(id, updates) {
    // Validate approved_amount if being updated
    if (updates.approved_amount !== undefined && updates.approved_amount !== null) {
      if (typeof updates.approved_amount !== 'number' || updates.approved_amount <= 0) {
        throw new Error('approved_amount must be a positive number greater than zero');
      }
    }

    // Validate tenure if being updated
    if (updates.tenure_months !== undefined && updates.tenure_months !== null) {
      const validTenures = [6, 12, 24];
      if (!validTenures.includes(updates.tenure_months)) {
        throw new Error('tenure_months must be one of: 6, 12, or 24');
      }
    }

    // Validate outstanding_balance if being updated
    if (updates.outstanding_balance !== undefined && updates.outstanding_balance !== null) {
      if (typeof updates.outstanding_balance !== 'number' || updates.outstanding_balance < 0) {
        throw new Error('outstanding_balance must be a non-negative number');
      }
    }

    if (Object.keys(updates).length === 0) {
      // No fields to update, return current record
      return await this.findById(id);
    }

    // Build dynamic SQL query
    const fields = Object.keys(updates);
    const setClause = fields.map((field, index) => `${field} = $${index + 2}`).join(', ');
    const values = [id, ...fields.map(field => updates[field])];

    const sql = `
      UPDATE loans 
      SET ${setClause}
      WHERE id = $1
      RETURNING *
    `;

    const result = await query(sql, values);
    
    if (result.rows.length === 0) {
      throw new Error('Loan not found');
    }

    return result.rows[0];
  }

  /**
   * Approve a loan application
   * Requirements: 11.4, 11.5
   * @param {string} id - Loan UUID
   * @param {number} approvedAmount - Approved loan amount
   * @param {number} tenureMonths - Loan tenure in months (6, 12, or 24)
   * @param {string} adminNotes - Admin's notes (optional)
   * @returns {Promise<Object>} - Updated loan record
   */
  static async approve(id, approvedAmount, tenureMonths, adminNotes = null) {
    // Validate inputs
    if (typeof approvedAmount !== 'number' || approvedAmount <= 0) {
      throw new Error('approvedAmount must be a positive number greater than zero');
    }

    const validTenures = [6, 12, 24];
    if (!validTenures.includes(tenureMonths)) {
      throw new Error('tenureMonths must be one of: 6, 12, or 24');
    }

    // Calculate processing fee (2% of approved amount)
    const processingFee = approvedAmount * 0.02;

    // Calculate monthly installment
    const monthlyInstallment = (approvedAmount + processingFee) / tenureMonths;

    // Calculate expected completion date (tenure months from now)
    const disbursementDate = new Date();
    const expectedCompletionDate = new Date(disbursementDate);
    expectedCompletionDate.setMonth(expectedCompletionDate.getMonth() + tenureMonths);

    // Set outstanding balance to approved amount + processing fee
    const outstandingBalance = approvedAmount + processingFee;

    const sql = `
      UPDATE loans 
      SET approved_amount = $1,
          processing_fee = $2,
          tenure_months = $3,
          monthly_installment = $4,
          disbursement_date = $5,
          expected_completion_date = $6,
          outstanding_balance = $7,
          status = 'active',
          approval_date = $8,
          admin_notes = $9
      WHERE id = $10
      RETURNING *
    `;

    const values = [
      approvedAmount,
      processingFee,
      tenureMonths,
      monthlyInstallment,
      disbursementDate,
      expectedCompletionDate,
      outstandingBalance,
      new Date(),
      adminNotes,
      id
    ];

    const result = await query(sql, values);
    
    if (result.rows.length === 0) {
      throw new Error('Loan not found');
    }

    return result.rows[0];
  }

  /**
   * Reject a loan application
   * Requirements: 11.5
   * @param {string} id - Loan UUID
   * @param {string} adminNotes - Admin's rejection notes
   * @returns {Promise<Object>} - Updated loan record
   */
  static async reject(id, adminNotes) {
    const sql = `
      UPDATE loans 
      SET status = 'rejected',
          approval_date = $1,
          admin_notes = $2
      WHERE id = $3
      RETURNING *
    `;

    const values = [new Date(), adminNotes, id];

    const result = await query(sql, values);
    
    if (result.rows.length === 0) {
      throw new Error('Loan not found');
    }

    return result.rows[0];
  }

  /**
   * Update loan status
   * Requirements: 11.5
   * @param {string} id - Loan UUID
   * @param {string} status - New status
   * @returns {Promise<Object>} - Updated loan record
   */
  static async updateStatus(id, status) {
    const validStatuses = ['pending', 'approved', 'rejected', 'active', 'completed', 'defaulted'];
    
    if (!validStatuses.includes(status)) {
      throw new Error(`Invalid status. Must be one of: ${validStatuses.join(', ')}`);
    }

    const sql = `
      UPDATE loans 
      SET status = $1
      WHERE id = $2
      RETURNING *
    `;

    const result = await query(sql, [status, id]);
    
    if (result.rows.length === 0) {
      throw new Error('Loan not found');
    }

    return result.rows[0];
  }

  /**
   * Update loan outstanding balance
   * Requirements: 8.2
   * @param {string} id - Loan UUID
   * @param {number} newBalance - New outstanding balance
   * @returns {Promise<Object>} - Updated loan record
   */
  static async updateBalance(id, newBalance) {
    if (typeof newBalance !== 'number' || newBalance < 0) {
      throw new Error('newBalance must be a non-negative number');
    }

    // If balance reaches zero, update status to completed
    const status = newBalance === 0 ? 'completed' : undefined;

    const sql = status 
      ? `
        UPDATE loans 
        SET outstanding_balance = $1,
            status = $2
        WHERE id = $3
        RETURNING *
      `
      : `
        UPDATE loans 
        SET outstanding_balance = $1
        WHERE id = $2
        RETURNING *
      `;

    const values = status ? [newBalance, status, id] : [newBalance, id];

    const result = await query(sql, values);
    
    if (result.rows.length === 0) {
      throw new Error('Loan not found');
    }

    return result.rows[0];
  }

  /**
   * Find all pending loan applications
   * Requirements: 11.1, 11.4
   * @returns {Promise<Array>} - Array of pending loan records
   */
  static async findPending() {
    const sql = `
      SELECT l.*, m.name as member_name, m.email as member_email
      FROM loans l
      JOIN members m ON l.member_id = m.id
      WHERE l.status = 'pending'
      ORDER BY l.application_date ASC, l.created_at ASC
    `;

    const result = await query(sql);
    return result.rows;
  }

  /**
   * Find all loans with optional filters
   * Requirements: 11.1
   * @param {Object} filters - Optional filters (member_id, status, startDate, endDate, limit, offset)
   * @returns {Promise<Array>} - Array of loan records
   */
  static async findAll(filters = {}) {
    let sql = 'SELECT * FROM loans';
    const conditions = [];
    const values = [];
    let paramCount = 1;

    // Apply member_id filter
    if (filters.member_id) {
      conditions.push(`member_id = $${paramCount}`);
      values.push(filters.member_id);
      paramCount++;
    }

    // Apply status filter
    if (filters.status) {
      conditions.push(`status = $${paramCount}`);
      values.push(filters.status);
      paramCount++;
    }

    // Apply date range filters
    if (filters.startDate) {
      conditions.push(`application_date >= $${paramCount}`);
      values.push(filters.startDate);
      paramCount++;
    }

    if (filters.endDate) {
      conditions.push(`application_date <= $${paramCount}`);
      values.push(filters.endDate);
      paramCount++;
    }

    // Add WHERE clause if conditions exist
    if (conditions.length > 0) {
      sql += ' WHERE ' + conditions.join(' AND ');
    }

    // Add ordering
    sql += ' ORDER BY application_date DESC, created_at DESC';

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

module.exports = Loan;
