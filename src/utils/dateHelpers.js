/**
 * Date Helper Utilities
 * 
 * Provides functions for date calculations and formatting
 * used in repayment tracking and loan management.
 * Requirements: 12.3, 12.4
 */

/**
 * Check if a date is overdue (past the current date)
 * 
 * @param {Date|string} dueDate - The due date to check
 * @returns {boolean} True if the due date has passed, false otherwise
 * 
 * @example
 * isOverdue(new Date('2024-01-01')) // returns true (if current date is after 2024-01-01)
 * isOverdue(new Date('2025-12-31')) // returns false (if current date is before 2025-12-31)
 */
function isOverdue(dueDate) {
  if (!dueDate) {
    throw new Error('Due date is required');
  }

  // Convert to Date object if string
  const dueDateObj = dueDate instanceof Date 
    ? new Date(dueDate) 
    : new Date(dueDate);

  if (isNaN(dueDateObj.getTime())) {
    throw new Error('Invalid due date');
  }

  const currentDate = new Date();
  
  // Set time to start of day for both dates to compare only dates
  const dueDateStart = new Date(dueDateObj.getFullYear(), dueDateObj.getMonth(), dueDateObj.getDate());
  const currentDateStart = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate());

  return currentDateStart > dueDateStart;
}

/**
 * Calculate the number of days past a due date
 * Returns 0 if the due date has not passed yet
 * 
 * @param {Date|string} dueDate - The due date to calculate from
 * @param {Date|string} [referenceDate] - Optional reference date (defaults to current date)
 * @returns {number} Number of days past the due date (0 if not overdue)
 * 
 * @example
 * daysPastDue(new Date('2024-01-01')) // returns number of days since 2024-01-01
 * daysPastDue(new Date('2025-12-31')) // returns 0 (if current date is before 2025-12-31)
 * daysPastDue(new Date('2024-01-01'), new Date('2024-01-15')) // returns 14
 */
function daysPastDue(dueDate, referenceDate = null) {
  if (!dueDate) {
    throw new Error('Due date is required');
  }

  // Convert to Date objects if strings
  const dueDateObj = dueDate instanceof Date 
    ? new Date(dueDate) 
    : new Date(dueDate);

  if (isNaN(dueDateObj.getTime())) {
    throw new Error('Invalid due date');
  }

  const referenceDateObj = referenceDate 
    ? (referenceDate instanceof Date ? new Date(referenceDate) : new Date(referenceDate))
    : new Date();

  if (isNaN(referenceDateObj.getTime())) {
    throw new Error('Invalid reference date');
  }

  // Set time to start of day for both dates to compare only dates
  const dueDateStart = new Date(dueDateObj.getFullYear(), dueDateObj.getMonth(), dueDateObj.getDate());
  const referenceDateStart = new Date(referenceDateObj.getFullYear(), referenceDateObj.getMonth(), referenceDateObj.getDate());

  // Calculate difference in milliseconds and convert to days
  const diffInMs = referenceDateStart - dueDateStart;
  const diffInDays = Math.floor(diffInMs / (1000 * 60 * 60 * 24));

  // Return 0 if not overdue (negative difference)
  return Math.max(0, diffInDays);
}

/**
 * Check if a payment is late (more than 7 days past due)
 * Requirements: 12.3
 * 
 * @param {Date|string} dueDate - The due date to check
 * @param {Date|string} [referenceDate] - Optional reference date (defaults to current date)
 * @returns {boolean} True if more than 7 days past due, false otherwise
 * 
 * @example
 * isLate(new Date('2024-01-01')) // returns true if current date is more than 7 days after 2024-01-01
 */
function isLate(dueDate, referenceDate = null) {
  const days = daysPastDue(dueDate, referenceDate);
  return days > 7;
}

/**
 * Check if a loan should be flagged as defaulted (more than 30 days past due)
 * Requirements: 12.4
 * 
 * @param {Date|string} dueDate - The due date to check
 * @param {Date|string} [referenceDate] - Optional reference date (defaults to current date)
 * @returns {boolean} True if more than 30 days past due, false otherwise
 * 
 * @example
 * isDefaulted(new Date('2024-01-01')) // returns true if current date is more than 30 days after 2024-01-01
 */
function isDefaulted(dueDate, referenceDate = null) {
  const days = daysPastDue(dueDate, referenceDate);
  return days > 30;
}

/**
 * Format a date to ISO date string (YYYY-MM-DD)
 * 
 * @param {Date|string} date - The date to format
 * @returns {string} ISO date string
 * 
 * @example
 * formatDate(new Date('2024-01-15')) // returns '2024-01-15'
 */
function formatDate(date) {
  if (!date) {
    throw new Error('Date is required');
  }

  const dateObj = date instanceof Date ? date : new Date(date);

  if (isNaN(dateObj.getTime())) {
    throw new Error('Invalid date');
  }

  return dateObj.toISOString().split('T')[0];
}

/**
 * Add months to a date
 * 
 * @param {Date|string} date - The starting date
 * @param {number} months - Number of months to add
 * @returns {Date} New date with months added
 * 
 * @example
 * addMonths(new Date('2024-01-15'), 3) // returns Date('2024-04-15')
 */
function addMonths(date, months) {
  if (!date) {
    throw new Error('Date is required');
  }

  if (typeof months !== 'number') {
    throw new Error('Months must be a number');
  }

  const dateObj = date instanceof Date ? new Date(date) : new Date(date);

  if (isNaN(dateObj.getTime())) {
    throw new Error('Invalid date');
  }

  const result = new Date(dateObj);
  result.setMonth(result.getMonth() + months);

  return result;
}

module.exports = {
  isOverdue,
  daysPastDue,
  isLate,
  isDefaulted,
  formatDate,
  addMonths
};
