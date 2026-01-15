const express = require('express');
const { body, validationResult } = require('express-validator');
const { authenticateToken, requireAdmin } = require('../middleware/auth');
const { 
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
} = require('../controllers/adminController');

const router = express.Router();

/**
 * Middleware to handle validation errors
 */
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: {
        message: 'Validation failed',
        code: 'VALIDATION_ERROR',
        details: errors.array()
      }
    });
  }
  next();
};

/**
 * GET /api/v1/admin/members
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
 * Protected: Admin only
 */
router.get('/members', authenticateToken, requireAdmin, listMembers);

/**
 * GET /api/v1/admin/members/:id
 * Get detailed information for a specific member
 * Requirements: 10.2
 * 
 * Returns member details with financial summary
 * 
 * Protected: Admin only
 */
router.get('/members/:id', authenticateToken, requireAdmin, getMemberDetails);

/**
 * PUT /api/v1/admin/members/:id/status
 * Update member status
 * Requirements: 10.3
 * 
 * Body:
 * - status: New status (pending, active, suspended)
 * 
 * Protected: Admin only
 */
router.put(
  '/members/:id/status',
  authenticateToken,
  requireAdmin,
  [
    body('status')
      .notEmpty()
      .withMessage('Status is required')
      .isIn(['pending', 'active', 'suspended'])
      .withMessage('Status must be one of: pending, active, suspended'),
    
    handleValidationErrors
  ],
  updateMemberStatus
);

/**
 * GET /api/v1/admin/members/:id/financial-summary
 * Get financial summary for a specific member
 * Requirements: 10.2
 * 
 * This endpoint is an alias for getMemberDetails which already includes financial summary
 * 
 * Protected: Admin only
 */
router.get('/members/:id/financial-summary', authenticateToken, requireAdmin, getMemberDetails);

/**
 * GET /api/v1/admin/loans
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
 * Protected: Admin only
 */
router.get('/loans', authenticateToken, requireAdmin, listLoans);

/**
 * GET /api/v1/admin/loans/pending
 * Get all pending loan applications
 * Requirements: 11.1, 11.4
 * 
 * Returns loans with status "pending" ordered by application date
 * Includes member information for each loan
 * 
 * Protected: Admin only
 */
router.get('/loans/pending', authenticateToken, requireAdmin, getPendingLoans);

/**
 * PUT /api/v1/admin/loans/:id/review
 * Review a loan application (approve or reject)
 * Requirements: 11.4, 11.5
 * 
 * Body:
 * - action: "approve" or "reject" (required)
 * - approved_amount: Approved loan amount (required for approval)
 * - tenure_months: Loan tenure in months - 6, 12, or 24 (required for approval)
 * - admin_notes: Admin's notes (optional)
 * 
 * Protected: Admin only
 */
router.put(
  '/loans/:id/review',
  authenticateToken,
  requireAdmin,
  [
    body('action')
      .notEmpty()
      .withMessage('Action is required')
      .isIn(['approve', 'reject'])
      .withMessage('Action must be "approve" or "reject"'),
    
    body('approved_amount')
      .if(body('action').equals('approve'))
      .notEmpty()
      .withMessage('Approved amount is required for approval')
      .isFloat({ gt: 0 })
      .withMessage('Approved amount must be a positive number'),
    
    body('tenure_months')
      .if(body('action').equals('approve'))
      .notEmpty()
      .withMessage('Tenure months is required for approval')
      .isIn([6, 12, 24])
      .withMessage('Tenure must be one of: 6, 12, or 24 months'),
    
    body('admin_notes')
      .optional()
      .isString()
      .withMessage('Admin notes must be a string'),
    
    handleValidationErrors
  ],
  reviewLoan
);

/**
 * GET /api/v1/admin/loans/:id
 * Get detailed information for a specific loan
 * Requirements: 11.1
 * 
 * Returns complete loan details with member information and repayment history
 * 
 * Protected: Admin only
 */
router.get('/loans/:id', authenticateToken, requireAdmin, getLoanDetails);

/**
 * GET /api/v1/admin/repayments/upcoming
 * Get upcoming repayments within the next 30 days
 * Requirements: 12.1
 * 
 * Query parameters:
 * - days: Number of days to look ahead (default: 30, max: 90)
 * 
 * Returns all installments due within the specified period for active loans.
 * Includes member details, loan reference, due date, and amount.
 * 
 * Protected: Admin only
 */
router.get('/repayments/upcoming', authenticateToken, requireAdmin, getUpcomingRepayments);

/**
 * GET /api/v1/admin/repayments/overdue
 * Get overdue repayments
 * Requirements: 12.2
 * 
 * Returns all installments past their due date.
 * Flags payments as "late" when 7 days past due.
 * Flags loans as "defaulted" when 30 days past due.
 * Includes member details, loan reference, due date, and amount.
 * 
 * Protected: Admin only
 */
router.get('/repayments/overdue', authenticateToken, requireAdmin, getOverdueRepayments);

/**
 * GET /api/v1/admin/repayments/on-track
 * Get on-track repayments
 * Requirements: 12.1, 12.2
 * 
 * Returns all loans that are on schedule (not overdue).
 * Includes member details, loan reference, and payment status.
 * 
 * Protected: Admin only
 */
router.get('/repayments/on-track', authenticateToken, requireAdmin, getOnTrackRepayments);

// ============================================
// Financial Reports Routes
// Requirements: 13.1, 13.2, 13.3, 13.4, 13.5
// ============================================

/**
 * GET /api/v1/admin/reports/contributions
 * Get contributions report aggregated by time period
 * Requirements: 13.1
 * 
 * Query parameters:
 * - period: Time period for aggregation (daily, weekly, monthly, yearly) - default: monthly
 * - startDate: Start date for report (optional)
 * - endDate: End date for report (optional)
 * 
 * Protected: Admin only
 */
router.get('/reports/contributions', authenticateToken, requireAdmin, getContributionsReport);

/**
 * GET /api/v1/admin/reports/loans
 * Get loans report with statistics
 * Requirements: 13.2
 * 
 * Returns count of active loans, total disbursed amounts, and total outstanding balances
 * 
 * Query parameters:
 * - startDate: Start date for report (optional)
 * - endDate: End date for report (optional)
 * 
 * Protected: Admin only
 */
router.get('/reports/loans', authenticateToken, requireAdmin, getLoansReport);

/**
 * GET /api/v1/admin/reports/repayments
 * Get repayments report with performance metrics
 * Requirements: 13.3
 * 
 * Returns repayment performance metrics including on-time and late payment counts
 * 
 * Query parameters:
 * - startDate: Start date for report (optional)
 * - endDate: End date for report (optional)
 * 
 * Protected: Admin only
 */
router.get('/reports/repayments', authenticateToken, requireAdmin, getRepaymentsReport);

/**
 * GET /api/v1/admin/reports/defaulters
 * Get defaulters report
 * Requirements: 13.4
 * 
 * Returns all members with late or defaulted loans
 * 
 * Protected: Admin only
 */
router.get('/reports/defaulters', authenticateToken, requireAdmin, getDefaultersReport);

/**
 * GET /api/v1/admin/reports/cooperative-balance
 * Get cooperative balance
 * Requirements: 13.5
 * 
 * Calculates: total contributions - total disbursed loans + total repayments received
 * 
 * Protected: Admin only
 */
router.get('/reports/cooperative-balance', authenticateToken, requireAdmin, getCooperativeBalance);

module.exports = router;
