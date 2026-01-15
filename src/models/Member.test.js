const Member = require('./Member');
const { query } = require('../config/database');

// Mock the database module
jest.mock('../config/database');

describe('Member Model', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('isValidEmail', () => {
    it('should validate correct email formats', () => {
      expect(Member.isValidEmail('test@example.com')).toBe(true);
      expect(Member.isValidEmail('user.name+tag@example.co.uk')).toBe(true);
      expect(Member.isValidEmail('user123@test-domain.com')).toBe(true);
    });

    it('should reject invalid email formats', () => {
      expect(Member.isValidEmail('invalid')).toBe(false);
      expect(Member.isValidEmail('invalid@')).toBe(false);
      expect(Member.isValidEmail('@example.com')).toBe(false);
      expect(Member.isValidEmail('test@.com')).toBe(false);
      expect(Member.isValidEmail('')).toBe(false);
    });
  });

  describe('validateMemberData', () => {
    it('should pass validation for valid member data', () => {
      const validData = {
        name: 'John Doe',
        email: 'john@example.com',
        phone: '+1234567890',
        national_id: 'ID123456',
        password_hash: 'hashedpassword123'
      };

      const result = Member.validateMemberData(validData);
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should fail validation for missing required fields', () => {
      const invalidData = {
        name: 'John Doe',
        email: 'john@example.com'
        // Missing phone, national_id, password_hash
      };

      const result = Member.validateMemberData(invalidData);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('phone is required');
      expect(result.errors).toContain('national_id is required');
      expect(result.errors).toContain('password_hash is required');
    });

    it('should fail validation for invalid email format', () => {
      const invalidData = {
        name: 'John Doe',
        email: 'invalid-email',
        phone: '+1234567890',
        national_id: 'ID123456',
        password_hash: 'hashedpassword123'
      };

      const result = Member.validateMemberData(invalidData);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('Invalid email format');
    });

    it('should fail validation for empty string fields', () => {
      const invalidData = {
        name: '',
        email: 'john@example.com',
        phone: '   ',
        national_id: 'ID123456',
        password_hash: 'hashedpassword123'
      };

      const result = Member.validateMemberData(invalidData);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('name is required');
      expect(result.errors).toContain('phone is required');
    });
  });

  describe('create', () => {
    it('should create a new member with valid data', async () => {
      const memberData = {
        name: 'John Doe',
        email: 'john@example.com',
        phone: '+1234567890',
        national_id: 'ID123456',
        password_hash: 'hashedpassword123',
        address: '123 Main St'
      };

      const mockMember = {
        id: 'uuid-123',
        ...memberData,
        membership_status: 'pending',
        total_contributions: 0.00,
        current_savings_balance: 0.00,
        created_at: new Date()
      };

      // Mock findByEmail and findByNationalId to return null (no duplicates)
      query
        .mockResolvedValueOnce({ rows: [] }) // findByEmail
        .mockResolvedValueOnce({ rows: [] }) // findByNationalId
        .mockResolvedValueOnce({ rows: [mockMember] }); // create

      const result = await Member.create(memberData);

      expect(result).toEqual(mockMember);
      expect(result.membership_status).toBe('pending');
      expect(result.total_contributions).toBe(0.00);
      expect(result.current_savings_balance).toBe(0.00);
    });

    it('should reject creation with duplicate email', async () => {
      const memberData = {
        name: 'John Doe',
        email: 'existing@example.com',
        phone: '+1234567890',
        national_id: 'ID123456',
        password_hash: 'hashedpassword123'
      };

      // Mock findByEmail to return existing member
      query.mockResolvedValueOnce({ rows: [{ id: 'existing-id', email: 'existing@example.com' }] });

      await expect(Member.create(memberData)).rejects.toThrow('Email already exists');
    });

    it('should reject creation with duplicate national ID', async () => {
      const memberData = {
        name: 'John Doe',
        email: 'john@example.com',
        phone: '+1234567890',
        national_id: 'EXISTING123',
        password_hash: 'hashedpassword123'
      };

      // Mock findByEmail to return null, findByNationalId to return existing
      query
        .mockResolvedValueOnce({ rows: [] }) // findByEmail
        .mockResolvedValueOnce({ rows: [{ id: 'existing-id', national_id: 'EXISTING123' }] }); // findByNationalId

      await expect(Member.create(memberData)).rejects.toThrow('National ID already exists');
    });

    it('should reject creation with invalid data', async () => {
      const invalidData = {
        name: 'John Doe',
        email: 'invalid-email',
        phone: '+1234567890'
        // Missing required fields
      };

      await expect(Member.create(invalidData)).rejects.toThrow('Validation failed');
    });
  });

  describe('findById', () => {
    it('should return member when found', async () => {
      const mockMember = {
        id: 'uuid-123',
        name: 'John Doe',
        email: 'john@example.com'
      };

      query.mockResolvedValueOnce({ rows: [mockMember] });

      const result = await Member.findById('uuid-123');
      expect(result).toEqual(mockMember);
    });

    it('should return null when member not found', async () => {
      query.mockResolvedValueOnce({ rows: [] });

      const result = await Member.findById('non-existent-id');
      expect(result).toBeNull();
    });
  });

  describe('findByEmail', () => {
    it('should return member when found', async () => {
      const mockMember = {
        id: 'uuid-123',
        email: 'john@example.com'
      };

      query.mockResolvedValueOnce({ rows: [mockMember] });

      const result = await Member.findByEmail('john@example.com');
      expect(result).toEqual(mockMember);
    });

    it('should return null when email not found', async () => {
      query.mockResolvedValueOnce({ rows: [] });

      const result = await Member.findByEmail('nonexistent@example.com');
      expect(result).toBeNull();
    });
  });

  describe('update', () => {
    it('should update allowed fields', async () => {
      const updates = {
        name: 'Jane Doe',
        phone: '+9876543210',
        address: '456 New St'
      };

      const mockUpdatedMember = {
        id: 'uuid-123',
        ...updates,
        email: 'john@example.com',
        membership_status: 'active'
      };

      query.mockResolvedValueOnce({ rows: [mockUpdatedMember] });

      const result = await Member.update('uuid-123', updates);
      expect(result).toEqual(mockUpdatedMember);
    });

    it('should filter out protected fields', async () => {
      const updates = {
        name: 'Jane Doe',
        membership_status: 'active', // Protected
        total_contributions: 1000, // Protected
        current_savings_balance: 500 // Protected
      };

      const mockMember = {
        id: 'uuid-123',
        name: 'Jane Doe',
        membership_status: 'pending', // Should remain unchanged
        total_contributions: 0,
        current_savings_balance: 0
      };

      query.mockResolvedValueOnce({ rows: [mockMember] });

      const result = await Member.update('uuid-123', updates);
      // Only name should be updated, protected fields ignored
      expect(result.name).toBe('Jane Doe');
    });

    it('should throw error when member not found', async () => {
      query.mockResolvedValueOnce({ rows: [] });

      await expect(Member.update('non-existent-id', { name: 'Test' }))
        .rejects.toThrow('Member not found');
    });
  });

  describe('updateStatus', () => {
    it('should update member status to active and set approval date', async () => {
      const mockMember = {
        id: 'uuid-123',
        membership_status: 'active',
        approval_date: expect.any(Date)
      };

      query.mockResolvedValueOnce({ rows: [mockMember] });

      const result = await Member.updateStatus('uuid-123', 'active');
      expect(result.membership_status).toBe('active');
    });

    it('should reject invalid status values', async () => {
      await expect(Member.updateStatus('uuid-123', 'invalid'))
        .rejects.toThrow('Invalid status');
    });

    it('should throw error when member not found', async () => {
      query.mockResolvedValueOnce({ rows: [] });

      await expect(Member.updateStatus('non-existent-id', 'active'))
        .rejects.toThrow('Member not found');
    });
  });

  describe('updateFinancials', () => {
    it('should update financial totals', async () => {
      const mockMember = {
        id: 'uuid-123',
        total_contributions: 1000.00,
        current_savings_balance: 800.00
      };

      query.mockResolvedValueOnce({ rows: [mockMember] });

      const result = await Member.updateFinancials('uuid-123', 1000.00, 800.00);
      expect(result.total_contributions).toBe(1000.00);
      expect(result.current_savings_balance).toBe(800.00);
    });

    it('should reject negative values', async () => {
      await expect(Member.updateFinancials('uuid-123', -100, 500))
        .rejects.toThrow('Financial values cannot be negative');

      await expect(Member.updateFinancials('uuid-123', 500, -100))
        .rejects.toThrow('Financial values cannot be negative');
    });

    it('should throw error when member not found', async () => {
      query.mockResolvedValueOnce({ rows: [] });

      await expect(Member.updateFinancials('non-existent-id', 100, 100))
        .rejects.toThrow('Member not found');
    });
  });

  describe('findAll', () => {
    it('should return all members without filters', async () => {
      const mockMembers = [
        { id: 'uuid-1', name: 'John Doe' },
        { id: 'uuid-2', name: 'Jane Smith' }
      ];

      query.mockResolvedValueOnce({ rows: mockMembers });

      const result = await Member.findAll();
      expect(result).toEqual(mockMembers);
      expect(result).toHaveLength(2);
    });

    it('should filter by status', async () => {
      const mockMembers = [
        { id: 'uuid-1', membership_status: 'active' }
      ];

      query.mockResolvedValueOnce({ rows: mockMembers });

      const result = await Member.findAll({ status: 'active' });
      expect(result).toEqual(mockMembers);
    });

    it('should apply pagination', async () => {
      const mockMembers = [
        { id: 'uuid-1', name: 'John Doe' }
      ];

      query.mockResolvedValueOnce({ rows: mockMembers });

      const result = await Member.findAll({ limit: 10, offset: 0 });
      expect(result).toEqual(mockMembers);
    });
  });
});
