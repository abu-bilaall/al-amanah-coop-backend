const Contribution = require('../models/Contribution');
const Member = require('../models/Member');

/**
 * Contribution Controller
 * Handles contribution recording, history, and summary operations
 * Requirements: 4.1, 4.2, 4.3, 5.1, 5.2, 5.3
 */

/**
 * Create a new contribution
 * Requirements: 4.1, 4.2, 4.3
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const createContribution = async (req, res) => {
  try {
    const { amount, payment_method, payment_reference, contribution_type } = req.body;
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

    // Verify member exists
    const member = await Member.findById(memberId);
    if (!member) {
      return res.status(404).json({
        error: {
          message: 'Member not found',
          code: 'MEMBER_NOT_FOUND'
        }
      });
    }

    // Create contribution data
    const contributionData = {
      member_id: memberId,
      amount,
      contribution_date: new Date(),
      payment_method: payment_method || null,
      payment_reference: payment_reference || null,
      status: 'confirmed',
      contribution_type: contribution_type || 'regular'
    };

    // Create contribution (this will also update member balances in a transaction)
    const contribution = await Contribution.create(contributionData);

    return res.status(201).json({
      message: 'Contribution recorded successfully',
      contribution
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
    console.error('Create contribution error:', error);
    return res.status(500).json({
      error: {
        message: 'An error occurred while recording the contribution',
        code: 'CONTRIBUTION_ERROR'
      }
    });
  }
};

/**
 * Get contribution history for authenticated member
 * Requirements: 5.1
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const getHistory = async (req, res) => {
  try {
    const memberId = req.user.id; // From authenticateToken middleware
    
    // Parse pagination parameters
    const limit = parseInt(req.query.limit) || 20;
    const offset = parseInt(req.query.offset) || 0;

    // Validate pagination parameters
    if (limit < 1 || limit > 100) {
      return res.status(400).json({
        error: {
          message: 'Limit must be between 1 and 100',
          code: 'INVALID_LIMIT'
        }
      });
    }

    if (offset < 0) {
      return res.status(400).json({
        error: {
          message: 'Offset must be non-negative',
          code: 'INVALID_OFFSET'
        }
      });
    }

    // Get contributions with pagination
    const contributions = await Contribution.findByMemberId(memberId, { limit, offset });

    return res.status(200).json({
      contributions,
      pagination: {
        limit,
        offset,
        count: contributions.length
      }
    });

  } catch (error) {
    console.error('Get contribution history error:', error);
    return res.status(500).json({
      error: {
        message: 'An error occurred while retrieving contribution history',
        code: 'HISTORY_ERROR'
      }
    });
  }
};

/**
 * Get contribution summary for authenticated member
 * Requirements: 5.2
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
const getSummary = async (req, res) => {
  try {
    const memberId = req.user.id; // From authenticateToken middleware

    // Get contribution summary
    const summary = await Contribution.getSummary(memberId);

    return res.status(200).json({
      summary
    });

  } catch (error) {
    // Handle member not found
    if (error.message.includes('Member not found')) {
      return res.status(404).json({
        error: {
          message: 'Member not found',
          code: 'MEMBER_NOT_FOUND'
        }
      });
    }

    console.error('Get contribution summary error:', error);
    return res.status(500).json({
      error: {
        message: 'An error occurred while retrieving contribution summary',
        code: 'SUMMARY_ERROR'
      }
    });
  }
};

module.exports = {
  createContribution,
  getHistory,
  getSummary
};
