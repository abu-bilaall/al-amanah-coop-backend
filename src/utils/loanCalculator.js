/**
 * Loan Calculator Utility
 * 
 * Provides functions for calculating loan-related financial values
 * including processing fees, monthly installments, completion dates,
 * and repayment schedules.
 */

/**
 * Calculate the processing fee for a loan
 * Processing fee is 2% of the approved loan amount
 * 
 * @param {number} approvedAmount - The approved loan amount
 * @returns {number} The processing fee (2% of approved amount)
 * 
 * @example
 * calculateProcessingFee(10000) // returns 200
 */
function calculateProcessingFee(approvedAmount) {
  if (typeof approvedAmount !== 'number' || approvedAmount <= 0) {
    throw new Error('Approved amount must be a positive number');
  }
  
  return approvedAmount * 0.02;
}

/**
 * Calculate the monthly installment for a loan
 * Monthly installment = (approved amount + processing fee) / tenure in months
 * 
 * @param {number} approvedAmount - The approved loan amount
 * @param {number} processingFee - The processing fee
 * @param {number} tenureMonths - The loan tenure in months
 * @returns {number} The monthly installment amount
 * 
 * @example
 * calculateMonthlyInstallment(10000, 200, 12) // returns 850
 */
function calculateMonthlyInstallment(approvedAmount, processingFee, tenureMonths) {
  if (typeof approvedAmount !== 'number' || approvedAmount <= 0) {
    throw new Error('Approved amount must be a positive number');
  }
  
  if (typeof processingFee !== 'number' || processingFee < 0) {
    throw new Error('Processing fee must be a non-negative number');
  }
  
  if (typeof tenureMonths !== 'number' || tenureMonths <= 0) {
    throw new Error('Tenure months must be a positive number');
  }
  
  const totalAmount = approvedAmount + processingFee;
  return totalAmount / tenureMonths;
}

/**
 * Calculate the expected completion date for a loan
 * Completion date = disbursement date + tenure months
 * 
 * @param {Date|string} disbursementDate - The loan disbursement date
 * @param {number} tenureMonths - The loan tenure in months
 * @returns {Date} The expected completion date
 * 
 * @example
 * calculateCompletionDate(new Date('2024-01-15'), 12) // returns Date('2025-01-15')
 */
function calculateCompletionDate(disbursementDate, tenureMonths) {
  if (!disbursementDate) {
    throw new Error('Disbursement date is required');
  }
  
  if (typeof tenureMonths !== 'number' || tenureMonths <= 0) {
    throw new Error('Tenure months must be a positive number');
  }
  
  // Convert to Date object if string
  const startDate = disbursementDate instanceof Date 
    ? new Date(disbursementDate) 
    : new Date(disbursementDate);
  
  if (isNaN(startDate.getTime())) {
    throw new Error('Invalid disbursement date');
  }
  
  // Create a new date and add the tenure months
  const completionDate = new Date(startDate);
  completionDate.setMonth(completionDate.getMonth() + tenureMonths);
  
  return completionDate;
}

/**
 * Generate a repayment schedule for a loan
 * Creates an array of installments with due dates and amounts
 * 
 * @param {Object} loan - The loan object
 * @param {number} loan.approved_amount - The approved loan amount
 * @param {number} loan.processing_fee - The processing fee
 * @param {number} loan.tenure_months - The loan tenure in months
 * @param {Date|string} loan.disbursement_date - The disbursement date
 * @param {number} loan.monthly_installment - The monthly installment amount
 * @returns {Array<Object>} Array of installment objects
 * 
 * @example
 * generateRepaymentSchedule({
 *   approved_amount: 10000,
 *   processing_fee: 200,
 *   tenure_months: 12,
 *   disbursement_date: new Date('2024-01-15'),
 *   monthly_installment: 850
 * })
 * // returns array of 12 installments with due dates and amounts
 */
function generateRepaymentSchedule(loan) {
  if (!loan) {
    throw new Error('Loan object is required');
  }
  
  const {
    approved_amount,
    processing_fee,
    tenure_months,
    disbursement_date,
    monthly_installment
  } = loan;
  
  // Validate required fields
  if (typeof approved_amount !== 'number' || approved_amount <= 0) {
    throw new Error('Valid approved amount is required');
  }
  
  if (typeof processing_fee !== 'number' || processing_fee < 0) {
    throw new Error('Valid processing fee is required');
  }
  
  if (typeof tenure_months !== 'number' || tenure_months <= 0) {
    throw new Error('Valid tenure months is required');
  }
  
  if (!disbursement_date) {
    throw new Error('Disbursement date is required');
  }
  
  if (typeof monthly_installment !== 'number' || monthly_installment <= 0) {
    throw new Error('Valid monthly installment is required');
  }
  
  // Convert disbursement date to Date object
  const startDate = disbursement_date instanceof Date 
    ? new Date(disbursement_date) 
    : new Date(disbursement_date);
  
  if (isNaN(startDate.getTime())) {
    throw new Error('Invalid disbursement date');
  }
  
  // Generate installment array
  const schedule = [];
  const totalAmount = approved_amount + processing_fee;
  let remainingBalance = totalAmount;
  
  for (let i = 1; i <= tenure_months; i++) {
    // Calculate due date (disbursement date + i months)
    const dueDate = new Date(startDate);
    dueDate.setMonth(dueDate.getMonth() + i);
    
    // For the last installment, use remaining balance to handle rounding
    const installmentAmount = i === tenure_months 
      ? remainingBalance 
      : monthly_installment;
    
    remainingBalance -= installmentAmount;
    
    schedule.push({
      installment_number: i,
      due_date: dueDate,
      amount: installmentAmount,
      outstanding_balance_before: remainingBalance + installmentAmount,
      outstanding_balance_after: Math.max(0, remainingBalance)
    });
  }
  
  return schedule;
}

module.exports = {
  calculateProcessingFee,
  calculateMonthlyInstallment,
  calculateCompletionDate,
  generateRepaymentSchedule
};
