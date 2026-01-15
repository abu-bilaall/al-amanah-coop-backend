const Repayment = require('./Repayment');
const { query } = require('../config/database');

// Mock the database module
jest.mock('../config/database');

describe('Repayment Model', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('validateRepaymentData', () => {
    it('should pass validation for valid repayment data', () => {
      const validData = {
        loan_id: 'loan-uuid-123',
        amount_paid: 500.00,
        outstanding_balance_after: 1500.00
      };

      const result = Repayment.validateRepaymentData(validData);
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should fail validation for missing required fields', () => {
      const invalidData = {
        loan_id: 'loan-uuid-123'
        // Missing amount_paid and outstanding_balance_after
      };

      const result = Repayment.validateRepaymentData(invalidData);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('amount_paid is required');
      expect(result.errors).toContain('outstanding_balance_after is required');
    });

    it('should fail validation for zero or negative amount', () => {
      const invalidData = {
        loan_id: 'loan-uuid-123',
        amount_paid: 0,
        outstanding_balance_after: 1000.00
      };

      const result = Repayment.validateRepaymentData(invalidData);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('amount_paid must be a positive number greater than zero');
    });

    it('should fail validation for negative outstanding balance', () => {
      const invalidData = {
        loan_id: 'loan-uuid-123',
        amount_paid: 500.00,
        outstanding_balance_after: -100.00
      };

      const result = Repayment.validateRepaymentData(invalidData);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('outstanding_balance_after must be a non-negative number');
    });
  });

  describe('calculateStatus', () => {
    it('should return on-time for payment made before due date', () => {
      const dueDate = new Date('2024-02-01');
      const paymentDate = new Date('2024-01-30');

      const status = Repayment.calculateStatus(dueDate, paymentDate);
      expect(status).toBe('on-time');
    });

    it('should return on-time for payment made on due date', () => {
      const dueDate = new Date('2024-02-01');
      const paymentDate = new Date('2024-02-01');

      const status = Repayment.calculateStatus(dueDate, paymentDate);
      expect(status).toBe('on-time');
    });

    it('should return on-time for payment made within 7 days after due date', () => {
      const dueDate = new Date('2024-02-01');
      const paymentDate = new Date('2024-02-05');

      const status = Repayment.calculateStatus(dueDate, paymentDate);
      expect(status).toBe('on-time');
    });

    it('should return late for payment made more than 7 days after due date', () => {
      const dueDate = new Date('2024-02-01');
      const paymentDate = new Date('2024-02-10');

      const status = Repayment.calculateStatus(dueDate, paymentDate);
      expect(status).toBe('late');
    });

    it('should return on-time when no due date is specified', () => {
      const status = Repayment.calculateStatus(null, new Date());
      expect(status).toBe('on-time');
    });
  });

  describe('create', () => {
    it('should create a new repayment with valid data', async () => {
      const repaymentData = {
        loan_id: 'loan-uuid-123',
        amount_paid: 500.00,
        outstanding_balance_after: 1500.00,
        payment_reference: 'REF123'
      };

      const mockRepayment = {
        id: 'repayment-uuid-123',
        ...repaymentData,
        payment_date: expect.any(Date),
        status: 'on-time',
        created_at: new Date()
      };

      query.mockResolvedValueOnce({ rows: [mockRepayment] });

      const result = await Repayment.create(repaymentData);

      expect(result).toEqual(mockRepayment);
      expect(result.status).toBe('on-time');
    });

    it('should reject creation with invalid data', async () => {
      const invalidData = {
        loan_id: 'loan-uuid-123',
        amount_paid: -100
        // Missing outstanding_balance_after
      };

      await expect(Repayment.create(invalidData)).rejects.toThrow('Validation failed');
    });
  });

  describe('findByLoanId', () => {
    it('should return all repayments for a loan', async () => {
      const mockRepayments = [
        { id: 'rep-1', loan_id: 'loan-123', amount_paid: 500 },
        { id: 'rep-2', loan_id: 'loan-123', amount_paid: 500 }
      ];

      query.mockResolvedValueOnce({ rows: mockRepayments });

      const result = await Repayment.findByLoanId('loan-123');
      expect(result).toEqual(mockRepayments);
      expect(result).toHaveLength(2);
    });

    it('should return empty array when no repayments found', async () => {
      query.mockResolvedValueOnce({ rows: [] });

      const result = await Repayment.findByLoanId('non-existent-loan');
      expect(result).toEqual([]);
    });
  });

  describe('findUpcoming', () => {
    it('should return upcoming repayments within specified days', async () => {
      const mockLoans = [
        {
          loan_id: 'loan-1',
          member_id: 'member-1',
          monthly_installment: 500,
          outstanding_balance: 2000,
          member_name: 'John Doe'
        }
      ];

      query.mockResolvedValueOnce({ rows: mockLoans });

      const result = await Repayment.findUpcoming(30);
      expect(result).toEqual(mockLoans);
    });
  });

  describe('findOverdue', () => {
    it('should return overdue loans with payment status', async () => {
      const mockLoans = [
        {
          loan_id: 'loan-1',
          member_id: 'member-1',
          outstanding_balance: 2000,
          expected_completion_date: new Date('2024-01-01'),
          days_overdue: 10,
          member_name: 'John Doe'
        }
      ];

      query.mockResolvedValueOnce({ rows: mockLoans });

      const result = await Repayment.findOverdue();
      expect(result).toHaveLength(1);
      expect(result[0]).toHaveProperty('payment_status');
      expect(result[0].payment_status).toBe('late');
    });

    it('should flag loans as defaulted when 30+ days overdue', async () => {
      const mockLoans = [
        {
          loan_id: 'loan-1',
          member_id: 'member-1',
          outstanding_balance: 2000,
          expected_completion_date: new Date('2024-01-01'),
          days_overdue: 35,
          member_name: 'John Doe'
        }
      ];

      query.mockResolvedValueOnce({ rows: mockLoans });

      const result = await Repayment.findOverdue();
      expect(result[0].payment_status).toBe('defaulted');
    });
  });
});
