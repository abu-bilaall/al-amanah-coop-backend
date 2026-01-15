const { checkLoanEligibility, calculateMembershipDuration } = require('./eligibilityChecker');
const Loan = require('../models/Loan');

// Mock the Loan model
jest.mock('../models/Loan');

describe('Eligibility Checker Utility', () => {
  describe('calculateMembershipDuration', () => {
    it('should calculate membership duration in months correctly', () => {
      const sixMonthsAgo = new Date();
      sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
      
      const duration = calculateMembershipDuration(sixMonthsAgo);
      expect(duration).toBe(6);
    });

    it('should calculate duration for less than 6 months', () => {
      const threeMonthsAgo = new Date();
      threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);
      
      const duration = calculateMembershipDuration(threeMonthsAgo);
      expect(duration).toBe(3);
    });

    it('should calculate duration for more than 6 months', () => {
      const twelveMonthsAgo = new Date();
      twelveMonthsAgo.setMonth(twelveMonthsAgo.getMonth() - 12);
      
      const duration = calculateMembershipDuration(twelveMonthsAgo);
      expect(duration).toBe(12);
    });
  });

  describe('checkLoanEligibility', () => {
    beforeEach(() => {
      jest.clearAllMocks();
    });

    it('should return eligible for a valid member with no active loans', async () => {
      const member = {
        id: 'member-123',
        membership_status: 'active',
        membership_start_date: new Date('2023-01-01'),
        total_contributions: 10000
      };

      Loan.findActiveLoan.mockResolvedValue(null);

      const result = await checkLoanEligibility(member, 15000);

      expect(result.eligible).toBe(true);
      expect(result.reasons).toEqual([]);
    });

    it('should reject member with inactive status', async () => {
      const member = {
        id: 'member-123',
        membership_status: 'pending',
        membership_start_date: new Date('2023-01-01'),
        total_contributions: 10000
      };

      Loan.findActiveLoan.mockResolvedValue(null);

      const result = await checkLoanEligibility(member, 15000);

      expect(result.eligible).toBe(false);
      expect(result.reasons).toContain('Member status must be "active" (current status: "pending")');
    });

    it('should reject member with less than 6 months membership', async () => {
      const threeMonthsAgo = new Date();
      threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);

      const member = {
        id: 'member-123',
        membership_status: 'active',
        membership_start_date: threeMonthsAgo,
        total_contributions: 10000
      };

      Loan.findActiveLoan.mockResolvedValue(null);

      const result = await checkLoanEligibility(member, 15000);

      expect(result.eligible).toBe(false);
      expect(result.reasons.some(r => r.includes('Membership duration must be at least 6 months'))).toBe(true);
    });

    it('should reject member requesting more than 2x contributions', async () => {
      const member = {
        id: 'member-123',
        membership_status: 'active',
        membership_start_date: new Date('2023-01-01'),
        total_contributions: 10000
      };

      Loan.findActiveLoan.mockResolvedValue(null);

      const result = await checkLoanEligibility(member, 25000);

      expect(result.eligible).toBe(false);
      expect(result.reasons.some(r => r.includes('Requested amount (25000) exceeds maximum allowed'))).toBe(true);
    });

    it('should reject member with existing active loan', async () => {
      const member = {
        id: 'member-123',
        membership_status: 'active',
        membership_start_date: new Date('2023-01-01'),
        total_contributions: 10000
      };

      Loan.findActiveLoan.mockResolvedValue({
        id: 'loan-456',
        status: 'active'
      });

      const result = await checkLoanEligibility(member, 15000);

      expect(result.eligible).toBe(false);
      expect(result.reasons.some(r => r.includes('Member already has an active loan'))).toBe(true);
    });

    it('should return multiple failure reasons when multiple rules fail', async () => {
      const threeMonthsAgo = new Date();
      threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);

      const member = {
        id: 'member-123',
        membership_status: 'pending',
        membership_start_date: threeMonthsAgo,
        total_contributions: 10000
      };

      Loan.findActiveLoan.mockResolvedValue({
        id: 'loan-456',
        status: 'active'
      });

      const result = await checkLoanEligibility(member, 25000);

      expect(result.eligible).toBe(false);
      expect(result.reasons.length).toBeGreaterThan(1);
    });

    it('should throw error for invalid inputs', async () => {
      await expect(checkLoanEligibility(null, 10000)).rejects.toThrow('Member object is required');
      
      const member = {
        id: 'member-123',
        membership_status: 'active',
        membership_start_date: new Date('2023-01-01'),
        total_contributions: 10000
      };

      await expect(checkLoanEligibility(member, 0)).rejects.toThrow('Requested amount must be a positive number');
      await expect(checkLoanEligibility(member, -100)).rejects.toThrow('Requested amount must be a positive number');
    });
  });
});
