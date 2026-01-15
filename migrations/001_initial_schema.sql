-- Al-Amanah Cooperative Society Database Schema
-- Migration: 001_initial_schema
-- Description: Create all tables for the cooperative management system

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create ENUM types
CREATE TYPE membership_status AS ENUM ('pending', 'active', 'suspended');
CREATE TYPE contribution_status AS ENUM ('pending', 'confirmed', 'failed');
CREATE TYPE contribution_type AS ENUM ('regular', 'additional');
CREATE TYPE loan_status AS ENUM ('pending', 'approved', 'rejected', 'active', 'completed', 'defaulted');
CREATE TYPE repayment_status AS ENUM ('on-time', 'late', 'missed');
CREATE TYPE fee_status AS ENUM ('paid', 'pending');

-- ============================================
-- MEMBERS TABLE
-- ============================================
CREATE TABLE members (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    phone VARCHAR(50) NOT NULL,
    national_id VARCHAR(100) NOT NULL UNIQUE,
    address TEXT,
    password_hash VARCHAR(255) NOT NULL,
    membership_start_date DATE NOT NULL DEFAULT CURRENT_DATE,
    membership_status membership_status NOT NULL DEFAULT 'pending',
    approval_date DATE,
    total_contributions DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    current_savings_balance DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    -- Constraints
    CONSTRAINT members_email_check CHECK (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'),
    CONSTRAINT members_total_contributions_check CHECK (total_contributions >= 0),
    CONSTRAINT members_savings_balance_check CHECK (current_savings_balance >= 0)
);

-- Indexes for members table
CREATE INDEX idx_members_email ON members(email);
CREATE INDEX idx_members_national_id ON members(national_id);
CREATE INDEX idx_members_status ON members(membership_status);
CREATE INDEX idx_members_start_date ON members(membership_start_date);

-- ============================================
-- ADMIN USERS TABLE
-- ============================================
CREATE TABLE admin_users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    username VARCHAR(100) NOT NULL UNIQUE,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'admin',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    -- Constraints
    CONSTRAINT admin_users_email_check CHECK (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$')
);

-- Indexes for admin_users table
CREATE INDEX idx_admin_users_username ON admin_users(username);
CREATE INDEX idx_admin_users_email ON admin_users(email);

-- ============================================
-- CONTRIBUTIONS TABLE
-- ============================================
CREATE TABLE contributions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    member_id UUID NOT NULL,
    amount DECIMAL(15, 2) NOT NULL,
    contribution_date DATE NOT NULL DEFAULT CURRENT_DATE,
    payment_method VARCHAR(100),
    payment_reference VARCHAR(255),
    status contribution_status NOT NULL DEFAULT 'confirmed',
    contribution_type contribution_type NOT NULL DEFAULT 'regular',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    -- Foreign key
    CONSTRAINT fk_contributions_member FOREIGN KEY (member_id) 
        REFERENCES members(id) ON DELETE CASCADE,
    
    -- Constraints
    CONSTRAINT contributions_amount_check CHECK (amount > 0)
);

-- Indexes for contributions table
CREATE INDEX idx_contributions_member_id ON contributions(member_id);
CREATE INDEX idx_contributions_date ON contributions(contribution_date DESC);
CREATE INDEX idx_contributions_status ON contributions(status);

-- ============================================
-- LOANS TABLE
-- ============================================
CREATE TABLE loans (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    member_id UUID NOT NULL,
    requested_amount DECIMAL(15, 2) NOT NULL,
    approved_amount DECIMAL(15, 2),
    loan_purpose TEXT NOT NULL,
    application_date DATE NOT NULL DEFAULT CURRENT_DATE,
    approval_date DATE,
    admin_notes TEXT,
    status loan_status NOT NULL DEFAULT 'pending',
    processing_fee DECIMAL(15, 2),
    tenure_months INTEGER,
    monthly_installment DECIMAL(15, 2),
    disbursement_date DATE,
    expected_completion_date DATE,
    outstanding_balance DECIMAL(15, 2),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    -- Foreign key
    CONSTRAINT fk_loans_member FOREIGN KEY (member_id) 
        REFERENCES members(id) ON DELETE CASCADE,
    
    -- Constraints
    CONSTRAINT loans_requested_amount_check CHECK (requested_amount > 0),
    CONSTRAINT loans_approved_amount_check CHECK (approved_amount IS NULL OR approved_amount > 0),
    CONSTRAINT loans_processing_fee_check CHECK (processing_fee IS NULL OR processing_fee >= 0),
    CONSTRAINT loans_tenure_check CHECK (tenure_months IS NULL OR tenure_months IN (6, 12, 24)),
    CONSTRAINT loans_monthly_installment_check CHECK (monthly_installment IS NULL OR monthly_installment > 0),
    CONSTRAINT loans_outstanding_balance_check CHECK (outstanding_balance IS NULL OR outstanding_balance >= 0)
);

-- Indexes for loans table
CREATE INDEX idx_loans_member_id ON loans(member_id);
CREATE INDEX idx_loans_status ON loans(status);
CREATE INDEX idx_loans_application_date ON loans(application_date DESC);
CREATE INDEX idx_loans_disbursement_date ON loans(disbursement_date);

-- ============================================
-- REPAYMENTS TABLE
-- ============================================
CREATE TABLE repayments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    loan_id UUID NOT NULL,
    payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
    amount_paid DECIMAL(15, 2) NOT NULL,
    payment_reference VARCHAR(255),
    status repayment_status NOT NULL DEFAULT 'on-time',
    outstanding_balance_after DECIMAL(15, 2) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    -- Foreign key
    CONSTRAINT fk_repayments_loan FOREIGN KEY (loan_id) 
        REFERENCES loans(id) ON DELETE CASCADE,
    
    -- Constraints
    CONSTRAINT repayments_amount_check CHECK (amount_paid > 0),
    CONSTRAINT repayments_balance_check CHECK (outstanding_balance_after >= 0)
);

-- Indexes for repayments table
CREATE INDEX idx_repayments_loan_id ON repayments(loan_id);
CREATE INDEX idx_repayments_payment_date ON repayments(payment_date DESC);
CREATE INDEX idx_repayments_status ON repayments(status);

-- ============================================
-- ADMINISTRATIVE FEES TABLE
-- ============================================
CREATE TABLE administrative_fees (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    loan_id UUID NOT NULL,
    fee_type VARCHAR(100) NOT NULL,
    amount DECIMAL(15, 2) NOT NULL,
    date_charged DATE NOT NULL DEFAULT CURRENT_DATE,
    status fee_status NOT NULL DEFAULT 'pending',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    
    -- Foreign key
    CONSTRAINT fk_admin_fees_loan FOREIGN KEY (loan_id) 
        REFERENCES loans(id) ON DELETE CASCADE,
    
    -- Constraints
    CONSTRAINT admin_fees_amount_check CHECK (amount >= 0)
);

-- Indexes for administrative_fees table
CREATE INDEX idx_admin_fees_loan_id ON administrative_fees(loan_id);
CREATE INDEX idx_admin_fees_date ON administrative_fees(date_charged DESC);
CREATE INDEX idx_admin_fees_status ON administrative_fees(status);

-- ============================================
-- TRIGGERS FOR UPDATED_AT
-- ============================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for members table
CREATE TRIGGER update_members_updated_at
    BEFORE UPDATE ON members
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Trigger for admin_users table
CREATE TRIGGER update_admin_users_updated_at
    BEFORE UPDATE ON admin_users
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Trigger for loans table
CREATE TRIGGER update_loans_updated_at
    BEFORE UPDATE ON loans
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- COMMENTS FOR DOCUMENTATION
-- ============================================

COMMENT ON TABLE members IS 'Stores member information and financial summary';
COMMENT ON TABLE admin_users IS 'Stores administrative user accounts';
COMMENT ON TABLE contributions IS 'Records all member contributions';
COMMENT ON TABLE loans IS 'Tracks loan applications and their lifecycle';
COMMENT ON TABLE repayments IS 'Records all loan repayment transactions';
COMMENT ON TABLE administrative_fees IS 'Tracks fees charged on loans';

COMMENT ON COLUMN members.total_contributions IS 'Cumulative sum of all confirmed contributions';
COMMENT ON COLUMN members.current_savings_balance IS 'Current available savings balance';
COMMENT ON COLUMN loans.processing_fee IS 'Calculated as 2% of approved amount';
COMMENT ON COLUMN loans.monthly_installment IS 'Calculated as (approved_amount + processing_fee) / tenure_months';
COMMENT ON COLUMN loans.outstanding_balance IS 'Remaining balance to be repaid';
