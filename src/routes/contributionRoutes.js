const express = require('express');
const { body, query, validationResult } = require('express-validator');
const { authenticateToken } = require('../middleware/auth');
const { createContribution, getHistory, getSummary } = require('../controllers/contributionController');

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
 * POST /api/v1/contributions
 * Record a new contribution
 * Requirements: 4.1
 * Protected: Requires authentication
 */
router.post(
  '/',
  authenticateToken,
  [
    body('amount')
      .notEmpty()
      .withMessage('Amount is required')
      .isFloat({ min: 0.01 })
      .withMessage('Amount must be a positive number greater than zero'),
    
    body('payment_method')
      .optional()
      .trim()
      .isLength({ max: 50 })
      .withMessage('Payment method must not exceed 50 characters'),
    
    body('payment_reference')
      .optional()
      .trim()
      .isLength({ max: 100 })
      .withMessage('Payment reference must not exceed 100 characters'),
    
    body('contribution_type')
      .optional()
      .isIn(['regular', 'additional'])
      .withMessage('Contribution type must be either "regular" or "additional"'),
    
    handleValidationErrors
  ],
  createContribution
);

/**
 * GET /api/v1/contributions/history
 * Get contribution history for authenticated member
 * Requirements: 5.1
 * Protected: Requires authentication
 */
router.get(
  '/history',
  authenticateToken,
  [
    query('limit')
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage('Limit must be an integer between 1 and 100'),
    
    query('offset')
      .optional()
      .isInt({ min: 0 })
      .withMessage('Offset must be a non-negative integer'),
    
    handleValidationErrors
  ],
  getHistory
);

/**
 * GET /api/v1/contributions/summary
 * Get contribution summary for authenticated member
 * Requirements: 5.2
 * Protected: Requires authentication
 */
router.get(
  '/summary',
  authenticateToken,
  getSummary
);

module.exports = router;
