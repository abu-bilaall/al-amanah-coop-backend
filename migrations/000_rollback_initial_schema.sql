-- Al-Amanah Cooperative Society Database Schema
-- Rollback Migration: 001_initial_schema
-- Description: Drop all tables and types created in initial schema

-- Drop tables in reverse order (respecting foreign key dependencies)
DROP TABLE IF EXISTS administrative_fees CASCADE;
DROP TABLE IF EXISTS repayments CASCADE;
DROP TABLE IF EXISTS loans CASCADE;
DROP TABLE IF EXISTS contributions CASCADE;
DROP TABLE IF EXISTS admin_users CASCADE;
DROP TABLE IF EXISTS members CASCADE;

-- Drop function
DROP FUNCTION IF EXISTS update_updated_at_column() CASCADE;

-- Drop ENUM types
DROP TYPE IF EXISTS fee_status CASCADE;
DROP TYPE IF EXISTS repayment_status CASCADE;
DROP TYPE IF EXISTS loan_status CASCADE;
DROP TYPE IF EXISTS contribution_type CASCADE;
DROP TYPE IF EXISTS contribution_status CASCADE;
DROP TYPE IF EXISTS membership_status CASCADE;

-- Note: We don't drop the uuid-ossp extension as it might be used by other databases
