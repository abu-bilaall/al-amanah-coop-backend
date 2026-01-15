const Loan = require('../models/Loan');

/**
 * Eligibility Checker Utility
 * Validates member eligibility for loan applications
 * Requirements: 6.1, 6.2, 6.3, 6.4, 6.6
 */

/**
 * Calculate membership duration in months
 * @param {Date} membershipStartDate - Date when member joined
 * @returns {number} - Number of months since membership started
 */
function calculateMembershipDuration(membershipStartDate) {
  const startDate = new Date(membershipStartDate);
  const currentDate = new Date();
  
  const yearsDiff = currentDate.getFullYear() - startDate.getFullYear();
  const monthsDiff = currentDate.getMonth() - startDate.getMonth();
  
  return yearsDiff * 12 + monthsDiff;
}

/**
 * Check if member meets all loan eligibility requirements
 * Requirements: 6.1, 6.2, 6.3, 6.4, 6.6
 * 
 * Eligibility Rules:
 * 1. Member status must be "active"
 * 2. Membership duration must be >= 6 months
 * 3. Requested amount must be <= 2x total contributions
 * 4. Member must not have an existing active loan
 * 
 * @param {Object} member - Member object with all member data
 * @param {number} requestedAmount - Loan amount being requested
 * @returns {Promise<Object>} - { eligible: boolean, reasons: string[] }
 */
async function checkLoanEligibility(member, requestedAmount) {
  const reasons = [];
  
  // Validate inputs
  if (!member) {
    throw new Error('Member object is required');
  }
  
  if (typeof requestedAmount !== 'number' || requestedAmount <= 0) {
    throw new Error('Requested amount must be a positive number');
  }
  
  // Rule 1: Check member status is "active"
  if (member.membership_status !== 'active') {
    reasons.push(`Member status must be "active" (current status: "${member.membership_status}")`);
  }
  
  // Rule 2: Check membership duration >= 6 months
  const membershipDuration = calculateMembershipDuration(member.membership_start_date);
  if (membershipDuration < 6) {
    reasons.push(`Membership duration must be at least 6 months (current: ${membershipDuration} months)`);
  }
  
  // Rule 3: Check requested amount <= 2x total contributions
  const maxLoanAmount = member.total_contributions * 2;
  if (requestedAmount > maxLoanAmount) {
    reasons.push(`Requested amount (${requestedAmount}) exceeds maximum allowed (${maxLoanAmount.toFixed(2)}, which is 2x total contributions of ${member.total_contributions})`);
  }
  
  // Rule 4: Check for existing active loans
  const activeLoan = await Loan.findActiveLoan(member.id);
  if (activeLoan) {
    reasons.push(`Member already has an active loan (Loan ID: ${activeLoan.id})`);
  }
  
  return {
    eligible: reasons.length === 0,
    reasons
  };
}

module.exports = {
  checkLoanEligibility,
  calculateMembershipDuration
};
