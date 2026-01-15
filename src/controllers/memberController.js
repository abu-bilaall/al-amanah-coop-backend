const Member = require('../models/Member');
const Contribution = require('../models/Contribution');
const Loan = require('../models/Loan');
const { checkLoanEligibility } = require('../utils/eligibilityChecker');

/**
 * Member Controller
 * Handles member profile and dashboard operations
 * Requirements: 3.1, 3.2, 3.3, 9.1, 9.2, 9.3, 9.4
 */

/**
 * Get authenticated member's profile
 * Requirements: 3.1
 * 
 * @param {Object} req - Express request object (req.user.id from auth middleware)
 * @param {Object} res - Express response object
 */
const getProfile = async (req, res) => {
  try {
    const memberId = req.user.id;

    // Fetch member data
    const member = await Member.findById(memberId);

    if (!member) {
      return res.status(404).json({
        error: {
          message: 'Member not found',
          code: 'MEMBER_NOT_FOUND'
        }
      });
    }

    // Get financial summary
    const contributionSummary = await Contribution.getSummary(memberId);

    // Remove sensitive data
    const { password_hash, ...memberData } = member;

    // Return profile with financial summary
    res.status(200).json({
      member: memberData,
      financial_summary: {
        total_contributions: contributionSummary.total_contributions,
        current_savings_balance: contributionSummary.current_savings_balance,
        contribution_count: contributionSummary.contribution_count
      }
    });
  } catch (error) {
    console.error('Error fetching member profile:', error);
    res.status(500).json({
      error: {
        message: 'Failed to fetch member profile',
        code: 'INTERNAL_SERVER_ERROR'
      }
    });
  }
};

/**
 * Update authenticated member's profile
 * Requirements: 3.2, 3.3
 * 
 * Protected fields (cannot be updated):
 * - membership_status
 * - total_contributions
 * - current_savings_balance
 * - approval_date
 * 
 * @param {Object} req - Express request object (req.user.id from auth middleware, req.body contains updates)
 * @param {Object} res - Express response object
 */
const updateProfile = async (req, res) => {
  try {
    const memberId = req.user.id;
    const updates = req.body;

    // Validate that there are updates to make
    if (!updates || Object.keys(updates).length === 0) {
      return res.status(400).json({
        error: {
          message: 'No update data provided',
          code: 'NO_UPDATE_DATA'
        }
      });
    }

    // Update member (Member.update handles protected field filtering)
    const updatedMember = await Member.update(memberId, updates);

    // Remove sensitive data
    const { password_hash, ...memberData } = updatedMember;

    res.status(200).json({
      message: 'Profile updated successfully',
      member: memberData
    });
  } catch (error) {
    console.error('Error updating member profile:', error);

    // Handle specific validation errors
    if (error.message.includes('Invalid email format') || 
        error.message.includes('Email already exists') ||
        error.message.includes('National ID already exists')) {
      return res.status(400).json({
        error: {
          message: error.message,
          code: 'VALIDATION_ERROR'
        }
      });
    }

    if (error.message === 'Member not found') {
      return res.status(404).json({
        error: {
          message: 'Member not found',
          code: 'MEMBER_NOT_FOUND'
        }
      });
    }

    res.status(500).json({
      error: {
        message: 'Failed to update member profile',
        code: 'INTERNAL_SERVER_ERROR'
      }
    });
  }
};

/**
 * Get authenticated member's dashboard with financial summary
 * Requirements: 9.1, 9.2, 9.3, 9.4
 * 
 * Dashboard includes:
 * - Current savings balance
 * - Total contributions
 * - Active loan information (if any)
 * - Next payment due date and amount (if active loan)
 * - Loan eligibility status (if no active loan)
 * - Contribution status for current month
 * 
 * @param {Object} req - Express request object (req.user.id from auth middleware)
 * @param {Object} res - Express response object
 */
const getDashboard = async (req, res) => {
  try {
    const memberId = req.user.id;

    // Fetch member data
    const member = await Member.findById(memberId);

    if (!member) {
      return res.status(404).json({
        error: {
          message: 'Member not found',
          code: 'MEMBER_NOT_FOUND'
        }
      });
    }

    // Get contribution summary
    const contributionSummary = await Contribution.getSummary(memberId);

    // Get active loan information
    const activeLoan = await Loan.findActiveLoan(memberId);

    // Build dashboard data
    const dashboard = {
      savings_balance: contributionSummary.current_savings_balance,
      total_contributions: contributionSummary.total_contributions,
      contribution_count: contributionSummary.contribution_count,
      membership_status: member.membership_status,
      member_since: member.membership_start_date
    };

    // Add active loan information if exists
    if (activeLoan) {
      dashboard.active_loan = {
        loan_id: activeLoan.id,
        approved_amount: parseFloat(activeLoan.approved_amount) || 0,
        outstanding_balance: parseFloat(activeLoan.outstanding_balance) || 0,
        monthly_installment: parseFloat(activeLoan.monthly_installment) || 0,
        tenure_months: activeLoan.tenure_months,
        disbursement_date: activeLoan.disbursement_date,
        expected_completion_date: activeLoan.expected_completion_date,
        next_payment_due: activeLoan.expected_completion_date // Simplified - would need repayment schedule for exact date
      };
    } else {
      // Check loan eligibility if no active loan
      const eligibility = await checkLoanEligibility(member, member.total_contributions * 2);
      
      dashboard.loan_eligibility = {
        eligible: eligibility.eligible,
        max_loan_amount: member.total_contributions * 2,
        reasons: eligibility.reasons
      };
    }

    // Check contribution status for current month
    const currentDate = new Date();
    const firstDayOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
    const lastDayOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0);

    const currentMonthContributions = await Contribution.findAll({
      member_id: memberId,
      startDate: firstDayOfMonth,
      endDate: lastDayOfMonth,
      status: 'confirmed'
    });

    dashboard.current_month_contribution = {
      contributed: currentMonthContributions.length > 0,
      count: currentMonthContributions.length,
      total_amount: currentMonthContributions.reduce((sum, c) => sum + parseFloat(c.amount || 0), 0)
    };

    // Get recent contributions (last 5)
    const recentContributions = await Contribution.findAll({
      member_id: memberId,
      limit: 5,
      orderBy: 'contribution_date',
      orderDirection: 'DESC'
    });

    dashboard.recent_contributions = recentContributions;

    res.status(200).json({
      dashboard
    });
  } catch (error) {
    console.error('Error fetching member dashboard:', error);
    res.status(500).json({
      error: {
        message: 'Failed to fetch member dashboard',
        code: 'INTERNAL_SERVER_ERROR'
      }
    });
  }
};

module.exports = {
  getProfile,
  updateProfile,
  getDashboard
};
