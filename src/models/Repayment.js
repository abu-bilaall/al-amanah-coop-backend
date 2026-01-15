const { query, getClient } = require('../config/database');

/**
 * Repayment Model
 * Handles all database operations for repayments table
 * Requirements: 8.1, 8.2, 12.1, 12.2, 12.3, 12.5
 */

class Repayment {
  /**
   * Validate repayment data
   * @param {Object} repaymentData - Repayment data to validate
   * @returns {Object} - { valid: boolean, errors: string[] }
   */
  static validateRepaymentData(repaymentData) {
    const errors = [];

    // Validate amount
    if (repaymentData.amount_paid === undefined || repaymentData.amount_paid === null) {
      errors.push('amount_paid is required');
    } else if (typeof repaymentData.amount_paid !== 'number' || repaymentData.amount_paid <= 0) {
      errors.push('amount_paid must be a positive number greater than zero');
    }

    // Validate loan_id
    if (!repaymentData.loan_id) {
      errors.push('loan_id is required');
    }

    // Validate outstanding_balance_after
    if (repaymentData.outstanding_balance_after === undefined || repaymentData.outstanding_balance_after === null) {
      errors.push('outstanding_balance_after is required');
    } else if (typeof repaymentData.outstanding_balance_after !== 'number' || repaymentData.outstanding_balance_after < 0) {
      errors.push('outstanding_balance_after must be a non-negative number');
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Calculate repayment status based on due date and payment date
   * Requirements: 12.3
   * @param {Date} dueDate - Expected due date for payment
   * @param {Date} paymentDate - Actual payment date
   * @returns {string} - Status: 'on-time', 'late', or 'missed'
   */
  static calculateStatus(dueDate, paymentDate) {
    if (!dueDate) {
      return 'on-time'; // Default if no due date specified
    }

    if (!paymentDate) {
      // No payment made yet, check if overdue
      const now = new Date();
      const daysPastDue = Math.floor((now - new Date(dueDate)) / (1000 * 60 * 60 * 24));
      
      if (daysPastDue > 7) {
        return 'late';
      } else if (daysPastDue > 0) {
        return 'missed';
      }
      return 'on-time';
    }

    // Payment made, check if it was on time
    const dueDateObj = new Date(dueDate);
    const paymentDateObj = new Date(paymentDate);
    const daysPastDue = Math.floor((paymentDateObj - dueDateObj) / (1000 * 60 * 60 * 24));

    if (daysPastDue > 7) {
      return 'late';
    }

    return 'on-time';
  }

  /**
   * Create a new repayment record
   * Requirements: 8.1, 8.2
   * @param {Object} repaymentData - Repayment information
   * @returns {Promise<Object>} - Created repayment record
   */
  static async create(repaymentData) {
    // Validate input
    const validation = this.validateRepaymentData(repaymentData);
    if (!validation.valid) {
      throw new Error(`Validation failed: ${validation.errors.join(', ')}`);
    }

    // Calculate status if due date is provided
    const status = repaymentData.due_date 
      ? this.calculateStatus(repaymentData.due_date, repaymentData.payment_date)
      : 'on-time';

    const sql = `
      INSERT INTO repayments (
        loan_id,
        payment_date,
        amount_paid,
        payment_reference,
        status,
        outstanding_balance_after
      )
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `;

    const values = [
      repaymentData.loan_id,
      repaymentData.payment_date || new Date(),
      repaymentData.amount_paid,
      repaymentData.payment_reference || null,
      status,
      repaymentData.outstanding_balance_after
    ];

    const result = await query(sql, values);
    return result.rows[0];
  }

  /**
   * Find all repayments for a specific loan
   * Requirements: 8.1, 12.5
   * @param {string} loanId - Loan UUID
   * @returns {Promise<Array>} - Array of repayment records
   */
  static async findByLoanId(loanId) {
    const sql = `
      SELECT * FROM repayments
      WHERE loan_id = $1
      ORDER BY payment_date DESC, created_at DESC
    `;

    const result = await query(sql, [loanId]);
    return result.rows;
  }

  /**
   * Find upcoming repayments within specified days
   * Requirements: 12.1
   * @param {number} days - Number of days to look ahead (default: 30)
   * @returns {Promise<Array>} - Array of upcoming repayment records with loan and member details
   */
  static async findUpcoming(days = 30) {
    // Calculate upcoming installments based on loan schedules
    const sql = `
      SELECT 
        l.id as loan_id,
        l.member_id,
        l.monthly_installment,
        l.outstanding_balance,
        l.disbursement_date,
        l.tenure_months,
        l.expected_completion_date,
        m.name as member_name,
        m.email as member_email,
        m.phone as member_phone
      FROM loans l
      JOIN members m ON l.member_id = m.id
      WHERE l.status = 'active'
        AND l.outstanding_balance > 0
        AND l.expected_completion_date >= CURRENT_DATE
        AND l.expected_completion_date <= CURRENT_DATE + INTERVAL '${days} days'
      ORDER BY l.expected_completion_date ASC
    `;

    const result = await query(sql);
    return result.rows;
  }

  /**
   * Find overdue repayments
   * Requirements: 12.2, 12.3
   * @returns {Promise<Array>} - Array of overdue loan records with member details
   */
  static async findOverdue() {
    // Find loans that are past their expected completion date or have been active too long
    const sql = `
      SELECT 
        l.id as loan_id,
        l.member_id,
        l.monthly_installment,
        l.outstanding_balance,
        l.disbursement_date,
        l.tenure_months,
        l.expected_completion_date,
        l.status,
        m.name as member_name,
        m.email as member_email,
        m.phone as member_phone,
        EXTRACT(DAY FROM (CURRENT_DATE - l.expected_completion_date)) as days_overdue
      FROM loans l
      JOIN members m ON l.member_id = m.id
      WHERE l.status = 'active'
        AND l.outstanding_balance > 0
        AND l.expected_completion_date < CURRENT_DATE
      ORDER BY days_overdue DESC
    `;

    const result = await query(sql);
    
    // Calculate status for each overdue loan
    return result.rows.map(loan => {
      const daysOverdue = parseInt(loan.days_overdue) || 0;
      
      // Flag as late if 7+ days overdue, defaulted if 30+ days overdue
      let paymentStatus = 'overdue';
      if (daysOverdue >= 30) {
        paymentStatus = 'defaulted';
      } else if (daysOverdue >= 7) {
        paymentStatus = 'late';
      }
      
      return {
        ...loan,
        payment_status: paymentStatus,
        days_overdue: daysOverdue
      };
    });
  }
}

module.exports = Repayment;
