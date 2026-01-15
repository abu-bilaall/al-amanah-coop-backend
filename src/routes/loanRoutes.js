const express = require('express');
const { body, param, validationResult } = require('express-validator');
const { authenticateToken } = require('../middleware/auth');
const {
  applyForLoan,
  getLoans,
  getLoanDetails,
  getRepaymentSchedule,
  recordRepayment
} = require('../controllers/loanController');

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
 * POST /api/v1/loans/apply
 * Submit a loan application
 * Requirements: 6.1
 * Protected: Requires authentication
 */
router.post(
  '/apply',
  authenticateToken,
  [
    body('requested_amount')
      .notEmpty()
      .withMessage('Requested amount is required')
      .isFloat({ min: 0.01 })
      .withMessage('Requested amount must be a positive number greater than zero'),
    
    body('loan_purpose')
      .notEmpty()
      .withMessage('Loan purpose is required')
      .trim()
      .isLength({ min: 10, max: 500 })
      .withMessage('Loan purpose must be between 10 and 500 characters'),
    
    body('tenure_months')
      .optional()
      .isIn([6, 12, 24])
      .withMessage('Tenure must be one of: 6, 12, or 24 months'),
    
    handleValidationErrors
  ],
  applyForLoan
);

/**
 * GET /api/v1/loans
 * Get all loans for authenticated member
 * Requirements: 7.1
 * Protected: Requires authentication
 */
router.get(
  '/',
  authenticateToken,
  getLoans
);

/**
 * GET /api/v1/loans/:id
 * Get loan details with repayment history
 * Requirements: 7.1, 7.2
 * Protected: Requires authentication
 */
router.get(
  '/:id',
  authenticateToken,
  [
    param('id')
      .notEmpty()
      .withMessage('Loan ID is required')
      .isUUID()
      .withMessage('Loan ID must be a valid UUID'),
    
    handleValidationErrors
  ],
  getLoanDetails
);

/**
 * GET /api/v1/loans/:id/repayment-schedule
 * Get repayment schedule for an approved loan
 * Requirements: 7.3
 * Protected: Requires authentication
 */
router.get(
  '/:id/repayment-schedule',
  authenticateToken,
  [
    param('id')
      .notEmpty()
      .withMessage('Loan ID is required')
      .isUUID()
      .withMessage('Loan ID must be a valid UUID'),
    
    handleValidationErrors
  ],
  getRepaymentSchedule
);

/**
 * POST /api/v1/loans/:id/repay
 * Record a loan repayment
 * Requirements: 8.1
 * Protected: Requires authentication
 */
router.post(
  '/:id/repay',
  authenticateToken,
  [
    param('id')
      .notEmpty()
      .withMessage('Loan ID is required')
      .isUUID()
      .withMessage('Loan ID must be a valid UUID'),
    
    body('amount')
      .notEmpty()
      .withMessage('Amount is required')
      .isFloat({ min: 0.01 })
      .withMessage('Amount must be a positive number greater than zero'),
    
    body('payment_reference')
      .optional()
      .trim()
      .isLength({ max: 100 })
      .withMessage('Payment reference must not exceed 100 characters'),
    
    handleValidationErrors
  ],
  recordRepayment
);

module.exports = router;
