const { query, getClient } = require('../config/database');

/**
 * Contribution Model
 * Handles all database operations for contributions table
 * Requirements: 4.1, 4.2, 4.3, 5.1, 5.2, 5.3
 */

class Contribution {
  /**
   * Validate contribution data
   * @param {Object} contributionData - Contribution data to validate
   * @returns {Object} - { valid: boolean, errors: string[] }
   */
  static validateContributionData(contributionData) {
    const errors = [];

    // Validate amount
    if (!contributionData.amount) {
      errors.push('amount is required');
    } else if (typeof contributionData.amount !== 'number' || contributionData.amount <= 0) {
      errors.push('amount must be a positive number greater than zero');
    }

    // Validate member_id
    if (!contributionData.member_id) {
      errors.push('member_id is required');
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Create a new contribution and update member balances
   * Requirements: 4.1, 4.2, 4.3
   * @param {Object} contributionData - Contribution information
   * @returns {Promise<Object>} - Created contribution record
   */
  static async create(contributionData) {
    // Validate input
    const validation = this.validateContributionData(contributionData);
    if (!validation.valid) {
      throw new Error(`Validation failed: ${validation.errors.join(', ')}`);
    }

    // Use a transaction to ensure data integrity
    const client = await getClient();
    
    try {
      await client.query('BEGIN');

      // Insert contribution
      const insertSql = `
        INSERT INTO contributions (
          member_id,
          amount,
          contribution_date,
          payment_method,
          payment_reference,
          status,
          contribution_type
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING *
      `;

      const insertValues = [
        contributionData.member_id,
        contributionData.amount,
        contributionData.contribution_date || new Date(),
        contributionData.payment_method || null,
        contributionData.payment_reference || null,
        contributionData.status || 'confirmed',
        contributionData.contribution_type || 'regular'
      ];

      const contributionResult = await client.query(insertSql, insertValues);
      const contribution = contributionResult.rows[0];

      // Update member's financial totals if contribution is confirmed
      if (contribution.status === 'confirmed') {
        const updateMemberSql = `
          UPDATE members
          SET total_contributions = total_contributions + $1,
              current_savings_balance = current_savings_balance + $1
          WHERE id = $2
          RETURNING *
        `;

        await client.query(updateMemberSql, [contribution.amount, contribution.member_id]);
      }

      await client.query('COMMIT');
      return contribution;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Find all contributions for a specific member
   * Requirements: 5.1
   * @param {string} memberId - Member UUID
   * @param {Object} options - Pagination options (limit, offset)
   * @returns {Promise<Array>} - Array of contribution records
   */
  static async findByMemberId(memberId, options = {}) {
    let sql = `
      SELECT * FROM contributions
      WHERE member_id = $1
      ORDER BY contribution_date DESC, created_at DESC
    `;

    const values = [memberId];
    let paramCount = 2;

    // Add pagination
    if (options.limit) {
      sql += ` LIMIT $${paramCount}`;
      values.push(options.limit);
      paramCount++;
    }

    if (options.offset) {
      sql += ` OFFSET $${paramCount}`;
      values.push(options.offset);
    }

    const result = await query(sql, values);
    return result.rows;
  }

  /**
   * Get contribution summary for a member
   * Requirements: 5.2
   * @param {string} memberId - Member UUID
   * @returns {Promise<Object>} - Summary with total contributions and current balance
   */
  static async getSummary(memberId) {
    // Get member's financial data
    const memberSql = `
      SELECT 
        total_contributions,
        current_savings_balance
      FROM members
      WHERE id = $1
    `;

    const memberResult = await query(memberSql, [memberId]);
    
    if (memberResult.rows.length === 0) {
      throw new Error('Member not found');
    }

    const member = memberResult.rows[0];

    // Get contribution count
    const countSql = `
      SELECT COUNT(*) as contribution_count
      FROM contributions
      WHERE member_id = $1 AND status = 'confirmed'
    `;

    const countResult = await query(countSql, [memberId]);

    return {
      total_contributions: parseFloat(member.total_contributions) || 0,
      current_savings_balance: parseFloat(member.current_savings_balance) || 0,
      contribution_count: parseInt(countResult.rows[0].contribution_count) || 0
    };
  }

  /**
   * Find all contributions with optional filters
   * Requirements: 5.1
   * @param {Object} filters - Optional filters (member_id, status, startDate, endDate, limit, offset)
   * @returns {Promise<Array>} - Array of contribution records
   */
  static async findAll(filters = {}) {
    let sql = 'SELECT * FROM contributions';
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
      conditions.push(`contribution_date >= $${paramCount}`);
      values.push(filters.startDate);
      paramCount++;
    }

    if (filters.endDate) {
      conditions.push(`contribution_date <= $${paramCount}`);
      values.push(filters.endDate);
      paramCount++;
    }

    // Add WHERE clause if conditions exist
    if (conditions.length > 0) {
      sql += ' WHERE ' + conditions.join(' AND ');
    }

    // Add ordering
    sql += ' ORDER BY contribution_date DESC, created_at DESC';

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

module.exports = Contribution;
