const Loan = require('../models/Loan');
const Repayment = require('../models/Repayment');
const Member = require('../models/Member');
const { checkLoanEligibility } = require('../utils/eligibilityChecker');
const { generateRepaymentSchedule } = require('../utils/loanCalculator');
const { getClient } = require('../config/database');

/**
 * Loan Controller
 * Handles loan application, retrieval, repayment schedule, and repayment recording
 * Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 7.1, 7.2, 7.3, 7.5, 8.1, 8.2, 8.3, 8.4, 8.5
 */

/**
 * Apply for a loan
 * Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const applyForLoan = async (req, res) => {
  try {
    const { requested_amount, loan_purpose, tenure_months } = req.body;
    const memberId = req.user.id; // From authenticateToken middleware

    // Validate requested amount
    if (!requested_amount || typeof requested_amount !== 'number' || requested_amount <= 0) {
      return res.status(400).json({
        error: {
          message: 'Requested amount must be a positive number greater than zero',
          code: 'INVALID_AMOUNT'
        }
      });
    }

    // Validate loan purpose
    if (!loan_purpose || loan_purpose.trim() === '') {
      return res.status(400).json({
        error: {
          message: 'Loan purpose is required',
          code: 'MISSING_LOAN_PURPOSE'
        }
      });
    }

    // Validate tenure if provided
    if (tenure_months !== undefined && tenure_months !== null) {
      const validTenures = [6, 12, 24];
      if (!validTenures.includes(tenure_months)) {
        return res.status(400).json({
          error: {
            message: 'Tenure must be one of: 6, 12, or 24 months',
            code: 'INVALID_TENURE'
          }
        });
      }
    }

    // Get member details
    const member = await Member.findById(memberId);
    if (!member) {
      return res.status(404).json({
        error: {
          message: 'Member not found',
          code: 'MEMBER_NOT_FOUND'
        }
      });
    }

    // Check loan eligibility
    const eligibility = await checkLoanEligibility(member, requested_amount);
    
    if (!eligibility.eligible) {
      return res.status(400).json({
        error: {
          message: 'Member is not eligible for this loan',
          code: 'INELIGIBLE_FOR_LOAN',
          details: {
            reasons: eligibility.reasons
          }
        }
      });
    }

    // Create loan application
    const loanData = {
      member_id: memberId,
      requested_amount,
      loan_purpose,
      tenure_months: tenure_months || null,
      application_date: new Date()
    };

    const loan = await Loan.create(loanData);

    return res.status(201).json({
      message: 'Loan application submitted successfully',
      loan
    });

  } catch (error) {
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
    console.error('Apply for loan error:', error);
    return res.status(500).json({
      error: {
        message: 'An error occurred while processing the loan application',
        code: 'LOAN_APPLICATION_ERROR'
      }
    });
  }
};

/**
 * Get all loans for authenticated member
 * Requirements: 7.1
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const getLoans = async (req, res) => {
  try {
    const memberId = req.user.id; // From authenticateToken middleware

    // Get all loans for this member
    const loans = await Loan.findByMemberId(memberId);

    return res.status(200).json({
      loans,
      count: loans.length
    });

  } catch (error) {
    console.error('Get loans error:', error);
    return res.status(500).json({
      error: {
        message: 'An error occurred while retrieving loans',
        code: 'LOANS_RETRIEVAL_ERROR'
      }
    });
  }
};

/**
 * Get loan details with repayment history
 * Requirements: 7.1, 7.2
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const getLoanDetails = async (req, res) => {
  try {
    const { id } = req.params;
    const memberId = req.user.id; // From authenticateToken middleware

    // Get loan details
    const loan = await Loan.findById(id);

    if (!loan) {
      return res.status(404).json({
        error: {
          message: 'Loan not found',
          code: 'LOAN_NOT_FOUND'
        }
      });
    }

    // Verify loan belongs to authenticated member
    if (loan.member_id !== memberId) {
      return res.status(403).json({
        error: {
          message: 'You do not have permission to access this loan',
          code: 'FORBIDDEN'
        }
      });
    }

    // Get repayment history
    const repayments = await Repayment.findByLoanId(id);

    return res.status(200).json({
      loan,
      repayments,
      repayment_count: repayments.length
    });

  } catch (error) {
    console.error('Get loan details error:', error);
    return res.status(500).json({
      error: {
        message: 'An error occurred while retrieving loan details',
        code: 'LOAN_DETAILS_ERROR'
      }
    });
  }
};

/**
 * Get repayment schedule for an approved loan
 * Requirements: 7.3, 7.4
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const getRepaymentSchedule = async (req, res) => {
  try {
    const { id } = req.params;
    const memberId = req.user.id; // From authenticateToken middleware

    // Get loan details
    const loan = await Loan.findById(id);

    if (!loan) {
      return res.status(404).json({
        error: {
          message: 'Loan not found',
          code: 'LOAN_NOT_FOUND'
        }
      });
    }

    // Verify loan belongs to authenticated member
    if (loan.member_id !== memberId) {
      return res.status(403).json({
        error: {
          message: 'You do not have permission to access this loan',
          code: 'FORBIDDEN'
        }
      });
    }

    // Check if loan is approved/active
    if (loan.status !== 'active' && loan.status !== 'completed') {
      return res.status(400).json({
        error: {
          message: 'Repayment schedule is only available for approved loans',
          code: 'LOAN_NOT_APPROVED',
          details: {
            current_status: loan.status
          }
        }
      });
    }

    // Generate repayment schedule
    const schedule = generateRepaymentSchedule(loan);

    return res.status(200).json({
      loan_id: loan.id,
      approved_amount: loan.approved_amount,
      processing_fee: loan.processing_fee,
      total_amount: parseFloat(loan.approved_amount) + parseFloat(loan.processing_fee),
      monthly_installment: loan.monthly_installment,
      tenure_months: loan.tenure_months,
      disbursement_date: loan.disbursement_date,
      expected_completion_date: loan.expected_completion_date,
      outstanding_balance: loan.outstanding_balance,
      schedule
    });

  } catch (error) {
    // Handle specific errors from generateRepaymentSchedule
    if (error.message.includes('required') || error.message.includes('Invalid')) {
      return res.status(400).json({
        error: {
          message: error.message,
          code: 'INVALID_LOAN_DATA'
        }
      });
    }

    console.error('Get repayment schedule error:', error);
    return res.status(500).json({
      error: {
        message: 'An error occurred while generating repayment schedule',
        code: 'SCHEDULE_GENERATION_ERROR'
      }
    });
  }
};

/**
 * Record a loan repayment
 * Requirements: 8.1, 8.2, 8.3, 8.4, 8.5
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const recordRepayment = async (req, res) => {
  const client = await getClient();
  
  try {
    const { id } = req.params;
    const { amount, payment_reference } = req.body;
    const memberId = req.user.id; // From authenticateToken middleware

    // Validate amount
    if (!amount || typeof amount !== 'number' || amount <= 0) {
      return res.status(400).json({
        error: {
          message: 'Amount must be a positive number greater than zero',
          code: 'INVALID_AMOUNT'
        }
      });
    }

    // Get loan details
    const loan = await Loan.findById(id);

    if (!loan) {
      return res.status(404).json({
        error: {
          message: 'Loan not found',
          code: 'LOAN_NOT_FOUND'
        }
      });
    }

    // Verify loan belongs to authenticated member
    if (loan.member_id !== memberId) {
      return res.status(403).json({
        error: {
          message: 'You do not have permission to make payments on this loan',
          code: 'FORBIDDEN'
        }
      });
    }

    // Validate loan is active
    if (loan.status !== 'active') {
      return res.status(400).json({
        error: {
          message: 'Repayments can only be made on active loans',
          code: 'LOAN_NOT_ACTIVE',
          details: {
            current_status: loan.status
          }
        }
      });
    }

    // Calculate new outstanding balance
    const currentBalance = parseFloat(loan.outstanding_balance) || 0;
    const paymentAmount = parseFloat(amount);
    
    if (paymentAmount > currentBalance) {
      return res.status(400).json({
        error: {
          message: `Payment amount (${paymentAmount}) exceeds outstanding balance (${currentBalance})`,
          code: 'AMOUNT_EXCEEDS_BALANCE'
        }
      });
    }

    const newBalance = currentBalance - paymentAmount;

    // Start transaction
    await client.query('BEGIN');

    // Create repayment record
    const repaymentData = {
      loan_id: id,
      payment_date: new Date(),
      amount_paid: paymentAmount,
      payment_reference: payment_reference || null,
      outstanding_balance_after: newBalance
    };

    const repayment = await Repayment.create(repaymentData);

    // Update loan balance (and status if completed)
    const updatedLoan = await Loan.updateBalance(id, newBalance);

    // Commit transaction
    await client.query('COMMIT');

    return res.status(201).json({
      message: newBalance === 0 
        ? 'Repayment recorded successfully. Loan completed!' 
        : 'Repayment recorded successfully',
      repayment,
      loan: {
        id: updatedLoan.id,
        status: updatedLoan.status,
        outstanding_balance: updatedLoan.outstanding_balance,
        is_completed: updatedLoan.status === 'completed'
      }
    });

  } catch (error) {
    // Rollback transaction on error
    await client.query('ROLLBACK');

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
    console.error('Record repayment error:', error);
    return res.status(500).json({
      error: {
        message: 'An error occurred while recording the repayment',
        code: 'REPAYMENT_ERROR'
      }
    });
  } finally {
    client.release();
  }
};

module.exports = {
  applyForLoan,
  getLoans,
  getLoanDetails,
  getRepaymentSchedule,
  recordRepayment
};
