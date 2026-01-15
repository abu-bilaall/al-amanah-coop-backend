const express = require('express');
const { body, validationResult } = require('express-validator');
const { authenticateToken } = require('../middleware/auth');
const { getProfile, updateProfile, getDashboard } = require('../controllers/memberController');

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
 * GET /api/v1/members/profile
 * Get authenticated member's profile
 * Requirements: 3.1
 */
router.get('/profile', authenticateToken, getProfile);

/**
 * PUT /api/v1/members/profile
 * Update authenticated member's profile
 * Requirements: 3.2
 * 
 * Protected fields (automatically filtered out):
 * - membership_status
 * - total_contributions
 * - current_savings_balance
 * - approval_date
 */
router.put(
  '/profile',
  authenticateToken,
  [
    body('name')
      .optional()
      .trim()
      .notEmpty()
      .withMessage('Name cannot be empty')
      .isLength({ min: 2, max: 100 })
      .withMessage('Name must be between 2 and 100 characters'),
    
    body('email')
      .optional()
      .trim()
      .notEmpty()
      .withMessage('Email cannot be empty')
      .isEmail()
      .withMessage('Invalid email format')
      .normalizeEmail(),
    
    body('phone')
      .optional()
      .trim()
      .notEmpty()
      .withMessage('Phone number cannot be empty')
      .matches(/^[+]?[\d\s\-()]+$/)
      .withMessage('Invalid phone number format'),
    
    body('national_id')
      .optional()
      .trim()
      .notEmpty()
      .withMessage('National ID cannot be empty')
      .isLength({ min: 5, max: 50 })
      .withMessage('National ID must be between 5 and 50 characters'),
    
    body('address')
      .optional()
      .trim()
      .isLength({ max: 500 })
      .withMessage('Address must not exceed 500 characters'),
    
    handleValidationErrors
  ],
  updateProfile
);

/**
 * GET /api/v1/members/dashboard
 * Get authenticated member's dashboard with financial summary
 * Requirements: 9.1
 */
router.get('/dashboard', authenticateToken, getDashboard);

module.exports = router;
