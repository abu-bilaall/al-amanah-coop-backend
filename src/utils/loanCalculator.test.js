/**
 * Unit tests for Loan Calculator Utility
 */

const {
  calculateProcessingFee,
  calculateMonthlyInstallment,
  calculateCompletionDate,
  generateRepaymentSchedule
} = require('./loanCalculator');

describe('Loan Calculator Utility', () => {
  describe('calculateProcessingFee', () => {
    it('should calculate 2% of approved amount', () => {
      expect(calculateProcessingFee(10000)).toBe(200);
      expect(calculateProcessingFee(5000)).toBe(100);
      expect(calculateProcessingFee(25000)).toBe(500);
    });

    it('should handle decimal amounts correctly', () => {
      expect(calculateProcessingFee(10500)).toBe(210);
      expect(calculateProcessingFee(7500.50)).toBe(150.01);
    });

    it('should throw error for invalid amounts', () => {
      expect(() => calculateProcessingFee(0)).toThrow('Approved amount must be a positive number');
      expect(() => calculateProcessingFee(-1000)).toThrow('Approved amount must be a positive number');
      expect(() => calculateProcessingFee('invalid')).toThrow('Approved amount must be a positive number');
    });
  });

  describe('calculateMonthlyInstallment', () => {
    it('should calculate monthly installment correctly', () => {
      expect(calculateMonthlyInstallment(10000, 200, 12)).toBe(850);
      expect(calculateMonthlyInstallment(5000, 100, 6)).toBe(850);
      expect(calculateMonthlyInstallment(20000, 400, 24)).toBe(850);
    });

    it('should handle decimal results', () => {
      const result = calculateMonthlyInstallment(10000, 200, 11);
      expect(result).toBeCloseTo(927.27, 2);
    });

    it('should throw error for invalid inputs', () => {
      expect(() => calculateMonthlyInstallment(0, 200, 12)).toThrow('Approved amount must be a positive number');
      expect(() => calculateMonthlyInstallment(10000, -100, 12)).toThrow('Processing fee must be a non-negative number');
      expect(() => calculateMonthlyInstallment(10000, 200, 0)).toThrow('Tenure months must be a positive number');
    });
  });

  describe('calculateCompletionDate', () => {
    it('should add tenure months to disbursement date', () => {
      const disbursementDate = new Date('2024-01-15');
      const completionDate = calculateCompletionDate(disbursementDate, 12);
      
      expect(completionDate.getFullYear()).toBe(2025);
      expect(completionDate.getMonth()).toBe(0); // January (0-indexed)
      expect(completionDate.getDate()).toBe(15);
    });

    it('should handle date strings', () => {
      const completionDate = calculateCompletionDate('2024-06-01', 6);
      
      expect(completionDate.getFullYear()).toBe(2024);
      expect(completionDate.getMonth()).toBe(11); // December (0-indexed)
      expect(completionDate.getDate()).toBe(1);
    });

    it('should handle month overflow correctly', () => {
      const disbursementDate = new Date('2024-10-15');
      const completionDate = calculateCompletionDate(disbursementDate, 6);
      
      expect(completionDate.getFullYear()).toBe(2025);
      expect(completionDate.getMonth()).toBe(3); // April (0-indexed)
    });

    it('should throw error for invalid inputs', () => {
      expect(() => calculateCompletionDate(null, 12)).toThrow('Disbursement date is required');
      expect(() => calculateCompletionDate('invalid-date', 12)).toThrow('Invalid disbursement date');
      expect(() => calculateCompletionDate(new Date('2024-01-15'), 0)).toThrow('Tenure months must be a positive number');
    });
  });

  describe('generateRepaymentSchedule', () => {
    it('should generate correct number of installments', () => {
      const loan = {
        approved_amount: 10000,
        processing_fee: 200,
        tenure_months: 12,
        disbursement_date: new Date('2024-01-15'),
        monthly_installment: 850
      };

      const schedule = generateRepaymentSchedule(loan);
      
      expect(schedule).toHaveLength(12);
    });

    it('should calculate due dates correctly', () => {
      const loan = {
        approved_amount: 10000,
        processing_fee: 200,
        tenure_months: 3,
        disbursement_date: new Date('2024-01-15'),
        monthly_installment: 3400
      };

      const schedule = generateRepaymentSchedule(loan);
      
      expect(schedule[0].due_date.getMonth()).toBe(1); // February
      expect(schedule[1].due_date.getMonth()).toBe(2); // March
      expect(schedule[2].due_date.getMonth()).toBe(3); // April
    });

    it('should include all required fields in each installment', () => {
      const loan = {
        approved_amount: 10000,
        processing_fee: 200,
        tenure_months: 6,
        disbursement_date: new Date('2024-01-15'),
        monthly_installment: 1700
      };

      const schedule = generateRepaymentSchedule(loan);
      
      schedule.forEach((installment, index) => {
        expect(installment).toHaveProperty('installment_number', index + 1);
        expect(installment).toHaveProperty('due_date');
        expect(installment).toHaveProperty('amount');
        expect(installment).toHaveProperty('outstanding_balance_before');
        expect(installment).toHaveProperty('outstanding_balance_after');
      });
    });

    it('should handle last installment rounding correctly', () => {
      const loan = {
        approved_amount: 10000,
        processing_fee: 200,
        tenure_months: 12,
        monthly_installment: 850
      };

      loan.disbursement_date = new Date('2024-01-15');
      const schedule = generateRepaymentSchedule(loan);
      
      // Sum of all installments should equal total amount
      const totalPaid = schedule.reduce((sum, inst) => sum + inst.amount, 0);
      expect(totalPaid).toBeCloseTo(10200, 2);
      
      // Last installment outstanding balance should be 0
      expect(schedule[schedule.length - 1].outstanding_balance_after).toBe(0);
    });

    it('should throw error for invalid loan object', () => {
      expect(() => generateRepaymentSchedule(null)).toThrow('Loan object is required');
      
      expect(() => generateRepaymentSchedule({
        approved_amount: 0,
        processing_fee: 200,
        tenure_months: 12,
        disbursement_date: new Date(),
        monthly_installment: 850
      })).toThrow('Valid approved amount is required');
      
      expect(() => generateRepaymentSchedule({
        approved_amount: 10000,
        processing_fee: 200,
        tenure_months: 12,
        disbursement_date: null,
        monthly_installment: 850
      })).toThrow('Disbursement date is required');
    });
  });
});
