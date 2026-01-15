const Member = require('../models/Member');
const Contribution = require('../models/Contribution');
const Loan = require('../models/Loan');
const Repayment = require('../models/Repayment');
const { query } = require('../config/database');
const { isLate, isDefaulted, daysPastDue } = require('../utils/dateHelpers');

/**
 * Admin Controller
 * Handles administrative operations for member management, loan management, and repayment tracking
 * Requirements: 10.1, 10.2, 10.3, 10.4, 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 12.1, 12.2, 12.3, 12.4, 12.5
 */

/**
 * List all members with optional filters
 * Requirements: 10.1
 * 
 * Query parameters:
 * - status: Filter by membership status (pending, active, suspended)
 * - startDate: Filter by join date (from)
 * - endDate: Filter by join date (to)
 * - page: Page number (default: 1)
 * - limit: Items per page (default: 20)
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const listMembers = async (req, res) => {
  try {
    const { status, startDate, endDate, page = 1, limit = 20 } = req.query;

    // Build filters object
    const filters = {};
    
    if (status) {
      const validStatuses = ['pending', 'active', 'suspended'];
      if (!validStatuses.includes(status)) {
        return res.status(400).json({
          error: {
            message: `Invalid status. Must be one of: ${validStatuses.join(', ')}`,
            code: 'INVALID_STATUS'
          }
        });
      }
      filters.status = status;
    }

    if (startDate) {
      filters.startDate = new Date(startDate);
      if (isNaN(filters.startDate.getTime())) {
        return res.status(400).json({
          error: {
            message: 'Invalid startDate format',
            code: 'INVALID_DATE'
          }
        });
      }
    }

    if (endDate) {
      filters.endDate = new Date(endDate);
      if (isNaN(filters.endDate.getTime())) {
        return res.status(400).json({
          error: {
            message: 'Invalid endDate format',
            code: 'INVALID_DATE'
          }
        });
      }
    }

    // Add pagination
    const pageNum = parseInt(page, 10);
    const limitNum = parseInt(limit, 10);

    if (isNaN(pageNum) || pageNum < 1) {
      return res.status(400).json({
        error: {
          message: 'Invalid page number',
          code: 'INVALID_PAGINATION'
        }
      });
    }

    if (isNaN(limitNum) || limitNum < 1 || limitNum > 100) {
      return res.status(400).json({
        error: {
          message: 'Invalid limit. Must be between 1 and 100',
          code: 'INVALID_PAGINATION'
        }
      });
    }

    filters.limit = limitNum;
    filters.offset = (pageNum - 1) * limitNum;

    // Fetch members
    const members = await Member.findAll(filters);

    // Remove sensitive data from all members
    const sanitizedMembers = members.map(member => {
      const { password_hash, ...memberData } = member;
      return memberData;
    });

    res.status(200).json({
      members: sanitizedMembers,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total: sanitizedMembers.length
      }
    });
  } catch (error) {
    console.error('Error listing members:', error);
    res.status(500).json({
      error: {
        message: 'Failed to list members',
        code: 'INTERNAL_SERVER_ERROR'
      }
    });
  }
};

/**
 * Get detailed information for a specific member
 * Requirements: 10.2
 * 
 * Returns member details with financial summary including:
 * - Member profile information
 * - Total contributions and current balance
 * - Contribution count
 * - Active loan information (if any)
 * - Loan history
 * 
 * @param {Object} req - Express request object (req.params.id)
 * @param {Object} res - Express response object
 */
const getMemberDetails = async (req, res) => {
  try {
    const { id } = req.params;

    // Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(id)) {
      return res.status(400).json({
        error: {
          message: 'Invalid member ID format',
          code: 'INVALID_ID'
        }
      });
    }

    // Fetch member data
    const member = await Member.findById(id);

    if (!member) {
      return res.status(404).json({
        error: {
          message: 'Member not found',
          code: 'MEMBER_NOT_FOUND'
        }
      });
    }

    // Get financial summary
    const contributionSummary = await Contribution.getSummary(id);

    // Get loan history
    const loans = await Loan.findByMemberId(id);

    // Get active loan
    const activeLoan = await Loan.findActiveLoan(id);

    // Remove sensitive data
    const { password_hash, ...memberData } = member;

    // Build response
    const response = {
      member: memberData,
      financial_summary: {
        total_contributions: contributionSummary.total_contributions,
        current_savings_balance: contributionSummary.current_savings_balance,
        contribution_count: contributionSummary.contribution_count
      },
      loan_summary: {
        total_loans: loans.length,
        active_loan: activeLoan ? {
          id: activeLoan.id,
          approved_amount: parseFloat(activeLoan.approved_amount) || 0,
          outstanding_balance: parseFloat(activeLoan.outstanding_balance) || 0,
          status: activeLoan.status
        } : null,
        loan_history: loans.map(loan => ({
          id: loan.id,
          requested_amount: parseFloat(loan.requested_amount) || 0,
          approved_amount: parseFloat(loan.approved_amount) || 0,
          status: loan.status,
          application_date: loan.application_date,
          approval_date: loan.approval_date
        }))
      }
    };

    res.status(200).json(response);
  } catch (error) {
    console.error('Error fetching member details:', error);
    res.status(500).json({
      error: {
        message: 'Failed to fetch member details',
        code: 'INTERNAL_SERVER_ERROR'
      }
    });
  }
};

/**
 * Update member status
 * Requirements: 10.3, 10.4
 * 
 * Validates status transitions and updates member record.
 * When changing from "pending" to "active", sets approval_date.
 * 
 * Valid statuses: pending, active, suspended
 * 
 * @param {Object} req - Express request object (req.params.id, req.body.status)
 * @param {Object} res - Express response object
 */
const updateMemberStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    // Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(id)) {
      return res.status(400).json({
        error: {
          message: 'Invalid member ID format',
          code: 'INVALID_ID'
        }
      });
    }

    // Validate status
    if (!status) {
      return res.status(400).json({
        error: {
          message: 'Status is required',
          code: 'MISSING_STATUS'
        }
      });
    }

    const validStatuses = ['pending', 'active', 'suspended'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        error: {
          message: `Invalid status. Must be one of: ${validStatuses.join(', ')}`,
          code: 'INVALID_STATUS'
        }
      });
    }

    // Fetch current member to validate transition
    const member = await Member.findById(id);

    if (!member) {
      return res.status(404).json({
        error: {
          message: 'Member not found',
          code: 'MEMBER_NOT_FOUND'
        }
      });
    }

    // Validate status transition (optional business logic)
    // For now, we allow any transition, but this could be enhanced
    // Example: Don't allow pending -> suspended without going through active

    // Update member status
    const updatedMember = await Member.updateStatus(id, status);

    // Remove sensitive data
    const { password_hash, ...memberData } = updatedMember;

    res.status(200).json({
      message: 'Member status updated successfully',
      member: memberData
    });
  } catch (error) {
    console.error('Error updating member status:', error);

    if (error.message === 'Member not found') {
      return res.status(404).json({
        error: {
          message: 'Member not found',
          code: 'MEMBER_NOT_FOUND'
        }
      });
    }

    if (error.message.includes('Invalid status')) {
      return res.status(400).json({
        error: {
          message: error.message,
          code: 'INVALID_STATUS'
        }
      });
    }

    res.status(500).json({
      error: {
        message: 'Failed to update member status',
        code: 'INTERNAL_SERVER_ERROR'
      }
    });
  }
};

/**
 * List all loans with optional filters
 * Requirements: 11.1
 * 
 * Query parameters:
 * - status: Filter by loan status (pending, approved, rejected, active, completed, defaulted)
 * - member_id: Filter by member ID
 * - startDate: Filter by application date (from)
 * - endDate: Filter by application date (to)
 * - page: Page number (default: 1)
 * - limit: Items per page (default: 20)
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const listLoans = async (req, res) => {
  try {
    const { status, member_id, startDate, endDate, page = 1, limit = 20 } = req.query;

    // Build filters object
    const filters = {};
    
    if (status) {
      const validStatuses = ['pending', 'approved', 'rejected', 'active', 'completed', 'defaulted'];
      if (!validStatuses.includes(status)) {
        return res.status(400).json({
          error: {
            message: `Invalid status. Must be one of: ${validStatuses.join(', ')}`,
            code: 'INVALID_STATUS'
          }
        });
      }
      filters.status = status;
    }

    if (member_id) {
      // Validate UUID format
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!uuidRegex.test(member_id)) {
        return res.status(400).json({
          error: {
            message: 'Invalid member ID format',
            code: 'INVALID_ID'
          }
        });
      }
      filters.member_id = member_id;
    }

    if (startDate) {
      filters.startDate = new Date(startDate);
      if (isNaN(filters.startDate.getTime())) {
        return res.status(400).json({
          error: {
            message: 'Invalid startDate format',
            code: 'INVALID_DATE'
          }
        });
      }
    }

    if (endDate) {
      filters.endDate = new Date(endDate);
      if (isNaN(filters.endDate.getTime())) {
        return res.status(400).json({
          error: {
            message: 'Invalid endDate format',
            code: 'INVALID_DATE'
          }
        });
      }
    }

    // Add pagination
    const pageNum = parseInt(page, 10);
    const limitNum = parseInt(limit, 10);

    if (isNaN(pageNum) || pageNum < 1) {
      return res.status(400).json({
        error: {
          message: 'Invalid page number',
          code: 'INVALID_PAGINATION'
        }
      });
    }

    if (isNaN(limitNum) || limitNum < 1 || limitNum > 100) {
      return res.status(400).json({
        error: {
          message: 'Invalid limit. Must be between 1 and 100',
          code: 'INVALID_PAGINATION'
        }
      });
    }

    filters.limit = limitNum;
    filters.offset = (pageNum - 1) * limitNum;

    // Fetch loans
    const loans = await Loan.findAll(filters);

    res.status(200).json({
      loans,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total: loans.length
      }
    });
  } catch (error) {
    console.error('Error listing loans:', error);
    res.status(500).json({
      error: {
        message: 'Failed to list loans',
        code: 'INTERNAL_SERVER_ERROR'
      }
    });
  }
};

/**
 * Get pending loan applications
 * Requirements: 11.1, 11.4
 * 
 * Returns all loans with status "pending" ordered by application date
 * Includes member information for each loan
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const getPendingLoans = async (req, res) => {
  try {
    // Fetch pending loans (includes member info via JOIN)
    const pendingLoans = await Loan.findPending();

    res.status(200).json({
      loans: pendingLoans,
      count: pendingLoans.length
    });
  } catch (error) {
    console.error('Error fetching pending loans:', error);
    res.status(500).json({
      error: {
        message: 'Failed to fetch pending loans',
        code: 'INTERNAL_SERVER_ERROR'
      }
    });
  }
};

/**
 * Review a loan application (approve or reject)
 * Requirements: 11.2, 11.3, 11.4, 11.5, 11.6, 11.7
 * 
 * For approval:
 * - Calculates processing fee (2% of approved amount)
 * - Calculates monthly installment
 * - Sets disbursement date and expected completion date
 * - Updates loan status to "active"
 * - Creates administrative fee record
 * 
 * For rejection:
 * - Updates loan status to "rejected"
 * - Stores admin notes
 * 
 * Body parameters:
 * - action: "approve" or "reject" (required)
 * - approved_amount: Approved loan amount (required for approval)
 * - tenure_months: Loan tenure in months - 6, 12, or 24 (required for approval)
 * - admin_notes: Admin's notes (optional)
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const reviewLoan = async (req, res) => {
  try {
    const { id } = req.params;
    const { action, approved_amount, tenure_months, admin_notes } = req.body;

    // Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(id)) {
      return res.status(400).json({
        error: {
          message: 'Invalid loan ID format',
          code: 'INVALID_ID'
        }
      });
    }

    // Validate action
    if (!action) {
      return res.status(400).json({
        error: {
          message: 'Action is required (approve or reject)',
          code: 'MISSING_ACTION'
        }
      });
    }

    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({
        error: {
          message: 'Invalid action. Must be "approve" or "reject"',
          code: 'INVALID_ACTION'
        }
      });
    }

    // Fetch loan to verify it exists and is pending
    const loan = await Loan.findById(id);

    if (!loan) {
      return res.status(404).json({
        error: {
          message: 'Loan not found',
          code: 'LOAN_NOT_FOUND'
        }
      });
    }

    if (loan.status !== 'pending') {
      return res.status(400).json({
        error: {
          message: `Loan cannot be reviewed. Current status: ${loan.status}`,
          code: 'INVALID_LOAN_STATUS',
          details: {
            current_status: loan.status
          }
        }
      });
    }

    if (action === 'approve') {
      // Validate approved amount
      if (!approved_amount || typeof approved_amount !== 'number' || approved_amount <= 0) {
        return res.status(400).json({
          error: {
            message: 'Approved amount must be a positive number greater than zero',
            code: 'INVALID_APPROVED_AMOUNT'
          }
        });
      }

      // Validate tenure
      if (!tenure_months) {
        return res.status(400).json({
          error: {
            message: 'Tenure months is required for approval',
            code: 'MISSING_TENURE'
          }
        });
      }

      const validTenures = [6, 12, 24];
      if (!validTenures.includes(tenure_months)) {
        return res.status(400).json({
          error: {
            message: 'Tenure must be one of: 6, 12, or 24 months',
            code: 'INVALID_TENURE'
          }
        });
      }

      // Approve the loan (this calculates fee, installment, dates, and updates status)
      const approvedLoan = await Loan.approve(id, approved_amount, tenure_months, admin_notes || null);

      // Create administrative fee record
      const feeData = {
        loan_id: id,
        fee_type: 'processing_fee',
        amount: approvedLoan.processing_fee,
        date_charged: new Date(),
        status: 'paid'
      };

      const feeSql = `
        INSERT INTO administrative_fees (loan_id, fee_type, amount, date_charged, status)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING *
      `;

      await query(feeSql, [
        feeData.loan_id,
        feeData.fee_type,
        feeData.amount,
        feeData.date_charged,
        feeData.status
      ]);

      return res.status(200).json({
        message: 'Loan approved successfully',
        loan: approvedLoan
      });

    } else if (action === 'reject') {
      // Reject the loan
      const rejectedLoan = await Loan.reject(id, admin_notes || 'No reason provided');

      return res.status(200).json({
        message: 'Loan rejected successfully',
        loan: rejectedLoan
      });
    }

  } catch (error) {
    console.error('Error reviewing loan:', error);

    if (error.message === 'Loan not found') {
      return res.status(404).json({
        error: {
          message: 'Loan not found',
          code: 'LOAN_NOT_FOUND'
        }
      });
    }

    if (error.message.includes('Invalid') || error.message.includes('must be')) {
      return res.status(400).json({
        error: {
          message: error.message,
          code: 'VALIDATION_ERROR'
        }
      });
    }

    res.status(500).json({
      error: {
        message: 'Failed to review loan',
        code: 'INTERNAL_SERVER_ERROR'
      }
    });
  }
};

/**
 * Get detailed loan information with full repayment history
 * Requirements: 11.1, 11.6
 * 
 * Returns complete loan details including:
 * - All loan fields
 * - Member information
 * - Complete repayment history
 * 
 * @param {Object} req - Express request object (req.params.id)
 * @param {Object} res - Express response object
 */
const getLoanDetails = async (req, res) => {
  try {
    const { id } = req.params;

    // Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(id)) {
      return res.status(400).json({
        error: {
          message: 'Invalid loan ID format',
          code: 'INVALID_ID'
        }
      });
    }

    // Fetch loan data
    const loan = await Loan.findById(id);

    if (!loan) {
      return res.status(404).json({
        error: {
          message: 'Loan not found',
          code: 'LOAN_NOT_FOUND'
        }
      });
    }

    // Get member information
    const member = await Member.findById(loan.member_id);

    // Get repayment history
    const repayments = await Repayment.findByLoanId(id);

    // Build response
    const response = {
      loan,
      member: member ? {
        id: member.id,
        name: member.name,
        email: member.email,
        phone: member.phone,
        membership_status: member.membership_status
      } : null,
      repayments,
      repayment_count: repayments.length
    };

    res.status(200).json(response);
  } catch (error) {
    console.error('Error fetching loan details:', error);
    res.status(500).json({
      error: {
        message: 'Failed to fetch loan details',
        code: 'INTERNAL_SERVER_ERROR'
      }
    });
  }
};

/**
 * Get upcoming repayments within the next 30 days
 * Requirements: 12.1, 12.5
 * 
 * Returns all installments due within the next 30 days for active loans.
 * Includes member details, loan reference, due date, and amount.
 * 
 * Query parameters:
 * - days: Number of days to look ahead (default: 30, max: 90)
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const getUpcomingRepayments = async (req, res) => {
  try {
    const { days = 30 } = req.query;
    
    // Validate days parameter
    const daysNum = parseInt(days, 10);
    if (isNaN(daysNum) || daysNum < 1 || daysNum > 90) {
      return res.status(400).json({
        error: {
          message: 'Days must be a number between 1 and 90',
          code: 'INVALID_DAYS'
        }
      });
    }

    // Query active loans with upcoming due dates
    // Calculate next due date based on disbursement date and monthly installments
    const sql = `
      SELECT 
        l.id as loan_id,
        l.member_id,
        l.approved_amount,
        l.monthly_installment,
        l.outstanding_balance,
        l.disbursement_date,
        l.tenure_months,
        l.expected_completion_date,
        l.status as loan_status,
        m.name as member_name,
        m.email as member_email,
        m.phone as member_phone,
        m.national_id as member_national_id
      FROM loans l
      JOIN members m ON l.member_id = m.id
      WHERE l.status = 'active'
        AND l.outstanding_balance > 0
      ORDER BY l.expected_completion_date ASC
    `;

    const result = await query(sql);
    
    // Calculate next due date for each loan and filter upcoming ones
    const currentDate = new Date();
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + daysNum);
    
    const upcomingRepayments = [];
    
    for (const loan of result.rows) {
      // Calculate next due date based on disbursement date
      // Installments are due monthly from disbursement date
      const disbursementDate = new Date(loan.disbursement_date);
      let nextDueDate = new Date(disbursementDate);
      
      // Find the next due date that hasn't passed
      while (nextDueDate <= currentDate) {
        nextDueDate.setMonth(nextDueDate.getMonth() + 1);
      }
      
      // Check if next due date is within the specified days
      if (nextDueDate <= futureDate && nextDueDate > currentDate) {
        upcomingRepayments.push({
          loan_id: loan.loan_id,
          member_id: loan.member_id,
          member_name: loan.member_name,
          member_email: loan.member_email,
          member_phone: loan.member_phone,
          member_national_id: loan.member_national_id,
          approved_amount: parseFloat(loan.approved_amount) || 0,
          monthly_installment: parseFloat(loan.monthly_installment) || 0,
          outstanding_balance: parseFloat(loan.outstanding_balance) || 0,
          next_due_date: nextDueDate.toISOString().split('T')[0],
          days_until_due: Math.ceil((nextDueDate - currentDate) / (1000 * 60 * 60 * 24)),
          loan_status: loan.loan_status
        });
      }
    }
    
    // Sort by next due date
    upcomingRepayments.sort((a, b) => new Date(a.next_due_date) - new Date(b.next_due_date));

    res.status(200).json({
      repayments: upcomingRepayments,
      count: upcomingRepayments.length,
      period_days: daysNum
    });
  } catch (error) {
    console.error('Error fetching upcoming repayments:', error);
    res.status(500).json({
      error: {
        message: 'Failed to fetch upcoming repayments',
        code: 'INTERNAL_SERVER_ERROR'
      }
    });
  }
};

/**
 * Get overdue repayments
 * Requirements: 12.2, 12.3, 12.4, 12.5
 * 
 * Returns all installments past their due date.
 * Flags payments as "late" when 7 days past due.
 * Flags loans as "defaulted" when 30 days past due.
 * Includes member details, loan reference, due date, and amount.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const getOverdueRepayments = async (req, res) => {
  try {
    // Query active loans to check for overdue payments
    const sql = `
      SELECT 
        l.id as loan_id,
        l.member_id,
        l.approved_amount,
        l.monthly_installment,
        l.outstanding_balance,
        l.disbursement_date,
        l.tenure_months,
        l.expected_completion_date,
        l.status as loan_status,
        m.name as member_name,
        m.email as member_email,
        m.phone as member_phone,
        m.national_id as member_national_id
      FROM loans l
      JOIN members m ON l.member_id = m.id
      WHERE l.status = 'active'
        AND l.outstanding_balance > 0
      ORDER BY l.disbursement_date ASC
    `;

    const result = await query(sql);
    
    const currentDate = new Date();
    const overdueRepayments = [];
    const loansToDefault = [];
    
    for (const loan of result.rows) {
      // Calculate the most recent due date that should have been paid
      const disbursementDate = new Date(loan.disbursement_date);
      let lastDueDate = new Date(disbursementDate);
      
      // Find the most recent due date that has passed
      while (true) {
        const nextDue = new Date(lastDueDate);
        nextDue.setMonth(nextDue.getMonth() + 1);
        if (nextDue > currentDate) {
          break;
        }
        lastDueDate = nextDue;
      }
      
      // Check if this due date has passed (meaning payment is overdue)
      if (lastDueDate <= currentDate && lastDueDate > disbursementDate) {
        const daysOverdue = daysPastDue(lastDueDate, currentDate);
        
        // Determine payment status based on days overdue
        let paymentStatus = 'overdue';
        if (daysOverdue > 30) {
          paymentStatus = 'defaulted';
          loansToDefault.push(loan.loan_id);
        } else if (daysOverdue > 7) {
          paymentStatus = 'late';
        }
        
        overdueRepayments.push({
          loan_id: loan.loan_id,
          member_id: loan.member_id,
          member_name: loan.member_name,
          member_email: loan.member_email,
          member_phone: loan.member_phone,
          member_national_id: loan.member_national_id,
          approved_amount: parseFloat(loan.approved_amount) || 0,
          monthly_installment: parseFloat(loan.monthly_installment) || 0,
          outstanding_balance: parseFloat(loan.outstanding_balance) || 0,
          due_date: lastDueDate.toISOString().split('T')[0],
          days_overdue: daysOverdue,
          payment_status: paymentStatus,
          loan_status: loan.loan_status
        });
      }
    }
    
    // Update loans that should be flagged as defaulted
    for (const loanId of loansToDefault) {
      try {
        await Loan.updateStatus(loanId, 'defaulted');
      } catch (updateError) {
        console.error(`Failed to update loan ${loanId} to defaulted:`, updateError);
      }
    }
    
    // Sort by days overdue (most overdue first)
    overdueRepayments.sort((a, b) => b.days_overdue - a.days_overdue);

    res.status(200).json({
      repayments: overdueRepayments,
      count: overdueRepayments.length,
      late_count: overdueRepayments.filter(r => r.payment_status === 'late').length,
      defaulted_count: overdueRepayments.filter(r => r.payment_status === 'defaulted').length,
      loans_flagged_as_defaulted: loansToDefault.length
    });
  } catch (error) {
    console.error('Error fetching overdue repayments:', error);
    res.status(500).json({
      error: {
        message: 'Failed to fetch overdue repayments',
        code: 'INTERNAL_SERVER_ERROR'
      }
    });
  }
};

/**
 * Get on-track repayments
 * Requirements: 12.1, 12.2, 12.5
 * 
 * Returns all loans that are on schedule (not overdue).
 * Includes member details, loan reference, and payment status.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const getOnTrackRepayments = async (req, res) => {
  try {
    // Query active loans
    const sql = `
      SELECT 
        l.id as loan_id,
        l.member_id,
        l.approved_amount,
        l.monthly_installment,
        l.outstanding_balance,
        l.disbursement_date,
        l.tenure_months,
        l.expected_completion_date,
        l.status as loan_status,
        m.name as member_name,
        m.email as member_email,
        m.phone as member_phone,
        m.national_id as member_national_id
      FROM loans l
      JOIN members m ON l.member_id = m.id
      WHERE l.status = 'active'
        AND l.outstanding_balance > 0
      ORDER BY l.expected_completion_date ASC
    `;

    const result = await query(sql);
    
    const currentDate = new Date();
    const onTrackRepayments = [];
    
    for (const loan of result.rows) {
      // Calculate the most recent due date that should have been paid
      const disbursementDate = new Date(loan.disbursement_date);
      let lastDueDate = new Date(disbursementDate);
      
      // Find the most recent due date that has passed
      while (true) {
        const nextDue = new Date(lastDueDate);
        nextDue.setMonth(nextDue.getMonth() + 1);
        if (nextDue > currentDate) {
          break;
        }
        lastDueDate = nextDue;
      }
      
      // Calculate next due date
      let nextDueDate = new Date(lastDueDate);
      if (lastDueDate <= disbursementDate) {
        // First payment not yet due
        nextDueDate = new Date(disbursementDate);
        nextDueDate.setMonth(nextDueDate.getMonth() + 1);
      } else {
        nextDueDate.setMonth(nextDueDate.getMonth() + 1);
      }
      
      // Check if this loan is on track (no overdue payments)
      // A loan is on track if the last due date hasn't passed or if it's within 7 days
      const daysOverdue = lastDueDate > disbursementDate ? daysPastDue(lastDueDate, currentDate) : 0;
      
      if (daysOverdue <= 7) {
        onTrackRepayments.push({
          loan_id: loan.loan_id,
          member_id: loan.member_id,
          member_name: loan.member_name,
          member_email: loan.member_email,
          member_phone: loan.member_phone,
          member_national_id: loan.member_national_id,
          approved_amount: parseFloat(loan.approved_amount) || 0,
          monthly_installment: parseFloat(loan.monthly_installment) || 0,
          outstanding_balance: parseFloat(loan.outstanding_balance) || 0,
          next_due_date: nextDueDate.toISOString().split('T')[0],
          days_until_due: Math.max(0, Math.ceil((nextDueDate - currentDate) / (1000 * 60 * 60 * 24))),
          payment_status: 'on-track',
          loan_status: loan.loan_status
        });
      }
    }
    
    // Sort by next due date
    onTrackRepayments.sort((a, b) => new Date(a.next_due_date) - new Date(b.next_due_date));

    res.status(200).json({
      repayments: onTrackRepayments,
      count: onTrackRepayments.length
    });
  } catch (error) {
    console.error('Error fetching on-track repayments:', error);
    res.status(500).json({
      error: {
        message: 'Failed to fetch on-track repayments',
        code: 'INTERNAL_SERVER_ERROR'
      }
    });
  }
};

/**
 * Get contributions report aggregated by time period
 * Requirements: 13.1
 * 
 * Query parameters:
 * - period: Time period for aggregation (daily, weekly, monthly, yearly) - default: monthly
 * - startDate: Start date for report (optional)
 * - endDate: End date for report (optional)
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const getContributionsReport = async (req, res) => {
  try {
    const { period = 'monthly', startDate, endDate } = req.query;

    // Validate period
    const validPeriods = ['daily', 'weekly', 'monthly', 'yearly'];
    if (!validPeriods.includes(period)) {
      return res.status(400).json({
        error: {
          message: `Invalid period. Must be one of: ${validPeriods.join(', ')}`,
          code: 'INVALID_PERIOD'
        }
      });
    }

    // Build date truncation based on period
    let dateTrunc;
    switch (period) {
      case 'daily':
        dateTrunc = 'day';
        break;
      case 'weekly':
        dateTrunc = 'week';
        break;
      case 'monthly':
        dateTrunc = 'month';
        break;
      case 'yearly':
        dateTrunc = 'year';
        break;
    }

    // Build query with optional date filters
    let sql = `
      SELECT 
        DATE_TRUNC('${dateTrunc}', contribution_date) as period_start,
        COUNT(*) as contribution_count,
        SUM(amount) as total_amount,
        AVG(amount) as average_amount,
        MIN(amount) as min_amount,
        MAX(amount) as max_amount
      FROM contributions
      WHERE status = 'confirmed'
    `;

    const values = [];
    let paramCount = 1;

    if (startDate) {
      const parsedStartDate = new Date(startDate);
      if (isNaN(parsedStartDate.getTime())) {
        return res.status(400).json({
          error: {
            message: 'Invalid startDate format',
            code: 'INVALID_DATE'
          }
        });
      }
      sql += ` AND contribution_date >= $${paramCount}`;
      values.push(parsedStartDate);
      paramCount++;
    }

    if (endDate) {
      const parsedEndDate = new Date(endDate);
      if (isNaN(parsedEndDate.getTime())) {
        return res.status(400).json({
          error: {
            message: 'Invalid endDate format',
            code: 'INVALID_DATE'
          }
        });
      }
      sql += ` AND contribution_date <= $${paramCount}`;
      values.push(parsedEndDate);
      paramCount++;
    }

    sql += `
      GROUP BY DATE_TRUNC('${dateTrunc}', contribution_date)
      ORDER BY period_start DESC
    `;

    const result = await query(sql, values);

    // Get overall totals
    let totalsSql = `
      SELECT 
        COUNT(*) as total_contributions,
        COALESCE(SUM(amount), 0) as total_amount,
        COALESCE(AVG(amount), 0) as average_amount
      FROM contributions
      WHERE status = 'confirmed'
    `;

    const totalsValues = [];
    let totalsParamCount = 1;

    if (startDate) {
      totalsSql += ` AND contribution_date >= $${totalsParamCount}`;
      totalsValues.push(new Date(startDate));
      totalsParamCount++;
    }

    if (endDate) {
      totalsSql += ` AND contribution_date <= $${totalsParamCount}`;
      totalsValues.push(new Date(endDate));
    }

    const totalsResult = await query(totalsSql, totalsValues);

    res.status(200).json({
      report: {
        period,
        data: result.rows.map(row => ({
          period_start: row.period_start,
          contribution_count: parseInt(row.contribution_count) || 0,
          total_amount: parseFloat(row.total_amount) || 0,
          average_amount: parseFloat(row.average_amount) || 0,
          min_amount: parseFloat(row.min_amount) || 0,
          max_amount: parseFloat(row.max_amount) || 0
        })),
        totals: {
          total_contributions: parseInt(totalsResult.rows[0].total_contributions) || 0,
          total_amount: parseFloat(totalsResult.rows[0].total_amount) || 0,
          average_amount: parseFloat(totalsResult.rows[0].average_amount) || 0
        }
      }
    });
  } catch (error) {
    console.error('Error generating contributions report:', error);
    res.status(500).json({
      error: {
        message: 'Failed to generate contributions report',
        code: 'INTERNAL_SERVER_ERROR'
      }
    });
  }
};

/**
 * Get loans report with statistics
 * Requirements: 13.2
 * 
 * Returns count of active loans, total disbursed amounts, and total outstanding balances
 * 
 * Query parameters:
 * - startDate: Start date for report (optional)
 * - endDate: End date for report (optional)
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const getLoansReport = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    // Build base query for loan statistics
    let sql = `
      SELECT 
        status,
        COUNT(*) as count,
        COALESCE(SUM(approved_amount), 0) as total_approved,
        COALESCE(SUM(outstanding_balance), 0) as total_outstanding,
        COALESCE(SUM(processing_fee), 0) as total_fees
      FROM loans
      WHERE 1=1
    `;

    const values = [];
    let paramCount = 1;

    if (startDate) {
      const parsedStartDate = new Date(startDate);
      if (isNaN(parsedStartDate.getTime())) {
        return res.status(400).json({
          error: {
            message: 'Invalid startDate format',
            code: 'INVALID_DATE'
          }
        });
      }
      sql += ` AND application_date >= $${paramCount}`;
      values.push(parsedStartDate);
      paramCount++;
    }

    if (endDate) {
      const parsedEndDate = new Date(endDate);
      if (isNaN(parsedEndDate.getTime())) {
        return res.status(400).json({
          error: {
            message: 'Invalid endDate format',
            code: 'INVALID_DATE'
          }
        });
      }
      sql += ` AND application_date <= $${paramCount}`;
      values.push(parsedEndDate);
      paramCount++;
    }

    sql += ' GROUP BY status';

    const result = await query(sql, values);

    // Process results by status
    const statusBreakdown = {};
    let totalLoans = 0;
    let totalDisbursed = 0;
    let totalOutstanding = 0;
    let totalFees = 0;

    for (const row of result.rows) {
      statusBreakdown[row.status] = {
        count: parseInt(row.count) || 0,
        total_approved: parseFloat(row.total_approved) || 0,
        total_outstanding: parseFloat(row.total_outstanding) || 0,
        total_fees: parseFloat(row.total_fees) || 0
      };
      totalLoans += parseInt(row.count) || 0;
      
      // Only count disbursed amounts for active, completed, and defaulted loans
      if (['active', 'completed', 'defaulted'].includes(row.status)) {
        totalDisbursed += parseFloat(row.total_approved) || 0;
        totalFees += parseFloat(row.total_fees) || 0;
      }
      
      // Only count outstanding for active loans
      if (row.status === 'active') {
        totalOutstanding += parseFloat(row.total_outstanding) || 0;
      }
    }

    // Get active loans count specifically
    const activeLoans = statusBreakdown['active'] || { count: 0, total_approved: 0, total_outstanding: 0 };

    res.status(200).json({
      report: {
        summary: {
          total_loans: totalLoans,
          active_loans_count: activeLoans.count,
          total_disbursed: totalDisbursed,
          total_outstanding: totalOutstanding,
          total_processing_fees: totalFees
        },
        by_status: statusBreakdown
      }
    });
  } catch (error) {
    console.error('Error generating loans report:', error);
    res.status(500).json({
      error: {
        message: 'Failed to generate loans report',
        code: 'INTERNAL_SERVER_ERROR'
      }
    });
  }
};

/**
 * Get repayments report with performance metrics
 * Requirements: 13.3
 * 
 * Returns repayment performance metrics including on-time and late payment counts
 * 
 * Query parameters:
 * - startDate: Start date for report (optional)
 * - endDate: End date for report (optional)
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const getRepaymentsReport = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    // Build query for repayment statistics
    let sql = `
      SELECT 
        status,
        COUNT(*) as count,
        COALESCE(SUM(amount_paid), 0) as total_amount
      FROM repayments
      WHERE 1=1
    `;

    const values = [];
    let paramCount = 1;

    if (startDate) {
      const parsedStartDate = new Date(startDate);
      if (isNaN(parsedStartDate.getTime())) {
        return res.status(400).json({
          error: {
            message: 'Invalid startDate format',
            code: 'INVALID_DATE'
          }
        });
      }
      sql += ` AND payment_date >= $${paramCount}`;
      values.push(parsedStartDate);
      paramCount++;
    }

    if (endDate) {
      const parsedEndDate = new Date(endDate);
      if (isNaN(parsedEndDate.getTime())) {
        return res.status(400).json({
          error: {
            message: 'Invalid endDate format',
            code: 'INVALID_DATE'
          }
        });
      }
      sql += ` AND payment_date <= $${paramCount}`;
      values.push(parsedEndDate);
      paramCount++;
    }

    sql += ' GROUP BY status';

    const result = await query(sql, values);

    // Process results by status
    let totalRepayments = 0;
    let totalAmount = 0;
    let onTimeCount = 0;
    let lateCount = 0;
    let missedCount = 0;

    for (const row of result.rows) {
      const count = parseInt(row.count) || 0;
      const amount = parseFloat(row.total_amount) || 0;
      
      totalRepayments += count;
      totalAmount += amount;

      switch (row.status) {
        case 'on-time':
          onTimeCount += count;
          break;
        case 'late':
          lateCount += count;
          break;
        case 'missed':
          missedCount += count;
          break;
      }
    }

    // Calculate performance metrics
    const onTimeRate = totalRepayments > 0 ? (onTimeCount / totalRepayments) * 100 : 0;
    const lateRate = totalRepayments > 0 ? (lateCount / totalRepayments) * 100 : 0;

    res.status(200).json({
      report: {
        summary: {
          total_repayments: totalRepayments,
          total_amount_received: totalAmount,
          on_time_count: onTimeCount,
          late_count: lateCount,
          missed_count: missedCount
        },
        performance_metrics: {
          on_time_rate: parseFloat(onTimeRate.toFixed(2)),
          late_rate: parseFloat(lateRate.toFixed(2)),
          collection_efficiency: parseFloat(onTimeRate.toFixed(2)) // Same as on-time rate for now
        }
      }
    });
  } catch (error) {
    console.error('Error generating repayments report:', error);
    res.status(500).json({
      error: {
        message: 'Failed to generate repayments report',
        code: 'INTERNAL_SERVER_ERROR'
      }
    });
  }
};

/**
 * Get defaulters report
 * Requirements: 13.4
 * 
 * Returns all members with late or defaulted loans
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const getDefaultersReport = async (req, res) => {
  try {
    // Query members with late or defaulted loans
    const sql = `
      SELECT 
        m.id as member_id,
        m.name as member_name,
        m.email as member_email,
        m.phone as member_phone,
        m.national_id as member_national_id,
        m.membership_status,
        l.id as loan_id,
        l.approved_amount,
        l.outstanding_balance,
        l.disbursement_date,
        l.expected_completion_date,
        l.status as loan_status,
        l.tenure_months,
        l.monthly_installment
      FROM members m
      JOIN loans l ON m.id = l.member_id
      WHERE l.status IN ('active', 'defaulted')
        AND l.outstanding_balance > 0
      ORDER BY l.status DESC, l.expected_completion_date ASC
    `;

    const result = await query(sql);
    
    const currentDate = new Date();
    const defaulters = [];
    
    for (const row of result.rows) {
      // Calculate if this loan is late or defaulted based on payment schedule
      const disbursementDate = new Date(row.disbursement_date);
      let lastDueDate = new Date(disbursementDate);
      
      // Find the most recent due date that has passed
      while (true) {
        const nextDue = new Date(lastDueDate);
        nextDue.setMonth(nextDue.getMonth() + 1);
        if (nextDue > currentDate) {
          break;
        }
        lastDueDate = nextDue;
      }
      
      // Check if this due date has passed (meaning payment is overdue)
      if (lastDueDate > disbursementDate && lastDueDate <= currentDate) {
        const daysOverdue = Math.floor((currentDate - lastDueDate) / (1000 * 60 * 60 * 24));
        
        // Only include if 7+ days overdue (late) or 30+ days overdue (defaulted)
        if (daysOverdue >= 7 || row.loan_status === 'defaulted') {
          let paymentStatus = 'late';
          if (daysOverdue >= 30 || row.loan_status === 'defaulted') {
            paymentStatus = 'defaulted';
          }
          
          defaulters.push({
            member_id: row.member_id,
            member_name: row.member_name,
            member_email: row.member_email,
            member_phone: row.member_phone,
            member_national_id: row.member_national_id,
            membership_status: row.membership_status,
            loan_id: row.loan_id,
            approved_amount: parseFloat(row.approved_amount) || 0,
            outstanding_balance: parseFloat(row.outstanding_balance) || 0,
            monthly_installment: parseFloat(row.monthly_installment) || 0,
            disbursement_date: row.disbursement_date,
            expected_completion_date: row.expected_completion_date,
            loan_status: row.loan_status,
            days_overdue: daysOverdue,
            payment_status: paymentStatus
          });
        }
      }
    }
    
    // Sort by days overdue (most overdue first)
    defaulters.sort((a, b) => b.days_overdue - a.days_overdue);

    // Calculate summary statistics
    const lateCount = defaulters.filter(d => d.payment_status === 'late').length;
    const defaultedCount = defaulters.filter(d => d.payment_status === 'defaulted').length;
    const totalOutstanding = defaulters.reduce((sum, d) => sum + d.outstanding_balance, 0);

    res.status(200).json({
      report: {
        summary: {
          total_defaulters: defaulters.length,
          late_count: lateCount,
          defaulted_count: defaultedCount,
          total_outstanding_amount: totalOutstanding
        },
        defaulters
      }
    });
  } catch (error) {
    console.error('Error generating defaulters report:', error);
    res.status(500).json({
      error: {
        message: 'Failed to generate defaulters report',
        code: 'INTERNAL_SERVER_ERROR'
      }
    });
  }
};

/**
 * Get cooperative balance
 * Requirements: 13.5
 * 
 * Calculates: total contributions - total disbursed loans + total repayments received
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const getCooperativeBalance = async (req, res) => {
  try {
    // Get total confirmed contributions
    const contributionsSql = `
      SELECT COALESCE(SUM(amount), 0) as total_contributions
      FROM contributions
      WHERE status = 'confirmed'
    `;
    const contributionsResult = await query(contributionsSql);
    const totalContributions = parseFloat(contributionsResult.rows[0].total_contributions) || 0;

    // Get total disbursed loans (approved amount for active, completed, and defaulted loans)
    const disbursedSql = `
      SELECT COALESCE(SUM(approved_amount), 0) as total_disbursed
      FROM loans
      WHERE status IN ('active', 'completed', 'defaulted')
    `;
    const disbursedResult = await query(disbursedSql);
    const totalDisbursed = parseFloat(disbursedResult.rows[0].total_disbursed) || 0;

    // Get total repayments received
    const repaymentsSql = `
      SELECT COALESCE(SUM(amount_paid), 0) as total_repayments
      FROM repayments
    `;
    const repaymentsResult = await query(repaymentsSql);
    const totalRepayments = parseFloat(repaymentsResult.rows[0].total_repayments) || 0;

    // Calculate cooperative balance: contributions - disbursed + repayments
    const cooperativeBalance = totalContributions - totalDisbursed + totalRepayments;

    // Get additional metrics
    const memberCountSql = `
      SELECT COUNT(*) as total_members,
             COUNT(CASE WHEN membership_status = 'active' THEN 1 END) as active_members
      FROM members
    `;
    const memberCountResult = await query(memberCountSql);
    const totalMembers = parseInt(memberCountResult.rows[0].total_members) || 0;
    const activeMembers = parseInt(memberCountResult.rows[0].active_members) || 0;

    // Get outstanding loan balance
    const outstandingSql = `
      SELECT COALESCE(SUM(outstanding_balance), 0) as total_outstanding
      FROM loans
      WHERE status = 'active'
    `;
    const outstandingResult = await query(outstandingSql);
    const totalOutstanding = parseFloat(outstandingResult.rows[0].total_outstanding) || 0;

    res.status(200).json({
      report: {
        cooperative_balance: cooperativeBalance,
        breakdown: {
          total_contributions: totalContributions,
          total_disbursed: totalDisbursed,
          total_repayments: totalRepayments
        },
        additional_metrics: {
          total_members: totalMembers,
          active_members: activeMembers,
          total_outstanding_loans: totalOutstanding,
          available_for_lending: cooperativeBalance
        },
        formula: 'cooperative_balance = total_contributions - total_disbursed + total_repayments'
      }
    });
  } catch (error) {
    console.error('Error calculating cooperative balance:', error);
    res.status(500).json({
      error: {
        message: 'Failed to calculate cooperative balance',
        code: 'INTERNAL_SERVER_ERROR'
      }
    });
  }
};

module.exports = {
  listMembers,
  getMemberDetails,
  updateMemberStatus,
  listLoans,
  getPendingLoans,
  reviewLoan,
  getLoanDetails,
  getUpcomingRepayments,
  getOverdueRepayments,
  getOnTrackRepayments,
  getContributionsReport,
  getLoansReport,
  getRepaymentsReport,
  getDefaultersReport,
  getCooperativeBalance
};
