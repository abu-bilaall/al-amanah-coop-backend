/**
 * Unit Tests for Date Helper Utilities
 * Requirements: 12.3, 12.4
 */

const {
  isOverdue,
  daysPastDue,
  isLate,
  isDefaulted,
  formatDate,
  addMonths
} = require('./dateHelpers');

describe('Date Helper Utilities', () => {
  describe('isOverdue', () => {
    it('should return true for a date in the past', () => {
      const pastDate = new Date('2020-01-01');
      expect(isOverdue(pastDate)).toBe(true);
    });

    it('should return false for a date in the future', () => {
      const futureDate = new Date('2030-12-31');
      expect(isOverdue(futureDate)).toBe(false);
    });

    it('should return false for today', () => {
      const today = new Date();
      expect(isOverdue(today)).toBe(false);
    });

    it('should handle string dates', () => {
      expect(isOverdue('2020-01-01')).toBe(true);
      expect(isOverdue('2030-12-31')).toBe(false);
    });

    it('should throw error for invalid date', () => {
      expect(() => isOverdue('invalid-date')).toThrow('Invalid due date');
    });

    it('should throw error for missing date', () => {
      expect(() => isOverdue(null)).toThrow('Due date is required');
    });
  });

  describe('daysPastDue', () => {
    it('should return 0 for future dates', () => {
      const futureDate = new Date('2030-12-31');
      expect(daysPastDue(futureDate)).toBe(0);
    });

    it('should return 0 for today', () => {
      const today = new Date();
      expect(daysPastDue(today)).toBe(0);
    });

    it('should calculate days past due correctly with reference date', () => {
      const dueDate = new Date('2024-01-01');
      const referenceDate = new Date('2024-01-15');
      expect(daysPastDue(dueDate, referenceDate)).toBe(14);
    });

    it('should return 0 when reference date is before due date', () => {
      const dueDate = new Date('2024-01-15');
      const referenceDate = new Date('2024-01-01');
      expect(daysPastDue(dueDate, referenceDate)).toBe(0);
    });

    it('should handle string dates', () => {
      const result = daysPastDue('2024-01-01', '2024-01-15');
      expect(result).toBe(14);
    });

    it('should throw error for invalid due date', () => {
      expect(() => daysPastDue('invalid-date')).toThrow('Invalid due date');
    });

    it('should throw error for invalid reference date', () => {
      expect(() => daysPastDue('2024-01-01', 'invalid-date')).toThrow('Invalid reference date');
    });

    it('should throw error for missing due date', () => {
      expect(() => daysPastDue(null)).toThrow('Due date is required');
    });
  });

  describe('isLate', () => {
    it('should return true when more than 7 days past due', () => {
      const dueDate = new Date('2024-01-01');
      const referenceDate = new Date('2024-01-10');
      expect(isLate(dueDate, referenceDate)).toBe(true);
    });

    it('should return false when exactly 7 days past due', () => {
      const dueDate = new Date('2024-01-01');
      const referenceDate = new Date('2024-01-08');
      expect(isLate(dueDate, referenceDate)).toBe(false);
    });

    it('should return false when less than 7 days past due', () => {
      const dueDate = new Date('2024-01-01');
      const referenceDate = new Date('2024-01-05');
      expect(isLate(dueDate, referenceDate)).toBe(false);
    });

    it('should return false for future dates', () => {
      const futureDate = new Date('2030-12-31');
      expect(isLate(futureDate)).toBe(false);
    });
  });

  describe('isDefaulted', () => {
    it('should return true when more than 30 days past due', () => {
      const dueDate = new Date('2024-01-01');
      const referenceDate = new Date('2024-02-05');
      expect(isDefaulted(dueDate, referenceDate)).toBe(true);
    });

    it('should return false when exactly 30 days past due', () => {
      const dueDate = new Date('2024-01-01');
      const referenceDate = new Date('2024-01-31');
      expect(isDefaulted(dueDate, referenceDate)).toBe(false);
    });

    it('should return false when less than 30 days past due', () => {
      const dueDate = new Date('2024-01-01');
      const referenceDate = new Date('2024-01-20');
      expect(isDefaulted(dueDate, referenceDate)).toBe(false);
    });

    it('should return false for future dates', () => {
      const futureDate = new Date('2030-12-31');
      expect(isDefaulted(futureDate)).toBe(false);
    });
  });

  describe('formatDate', () => {
    it('should format date to ISO string', () => {
      const date = new Date('2024-01-15T10:30:00Z');
      expect(formatDate(date)).toBe('2024-01-15');
    });

    it('should handle string dates', () => {
      expect(formatDate('2024-01-15')).toBe('2024-01-15');
    });

    it('should throw error for invalid date', () => {
      expect(() => formatDate('invalid-date')).toThrow('Invalid date');
    });

    it('should throw error for missing date', () => {
      expect(() => formatDate(null)).toThrow('Date is required');
    });
  });

  describe('addMonths', () => {
    it('should add months to a date', () => {
      const date = new Date('2024-01-15');
      const result = addMonths(date, 3);
      expect(result.getMonth()).toBe(3); // April (0-indexed)
      expect(result.getDate()).toBe(15);
    });

    it('should handle year rollover', () => {
      const date = new Date('2024-11-15');
      const result = addMonths(date, 3);
      expect(result.getFullYear()).toBe(2025);
      expect(result.getMonth()).toBe(1); // February (0-indexed)
    });

    it('should handle negative months', () => {
      const date = new Date('2024-03-15');
      const result = addMonths(date, -2);
      expect(result.getMonth()).toBe(0); // January (0-indexed)
    });

    it('should handle string dates', () => {
      const result = addMonths('2024-01-15', 3);
      expect(result.getMonth()).toBe(3); // April (0-indexed)
    });

    it('should throw error for invalid date', () => {
      expect(() => addMonths('invalid-date', 3)).toThrow('Invalid date');
    });

    it('should throw error for missing date', () => {
      expect(() => addMonths(null, 3)).toThrow('Date is required');
    });

    it('should throw error for non-numeric months', () => {
      expect(() => addMonths(new Date(), 'invalid')).toThrow('Months must be a number');
    });
  });
});
