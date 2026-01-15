# Database Schema Documentation

## Overview

The Al-Amanah Cooperative Society database uses PostgreSQL with a relational schema designed to manage members, contributions, loans, and administrative operations.

## Entity Relationship Diagram

```
┌─────────────┐
│   members   │
└──────┬──────┘
       │
       ├──────────────┐
       │              │
       ▼              ▼
┌──────────────┐  ┌──────┐
│contributions │  │loans │
└──────────────┘  └───┬──┘
                      │
                      ├──────────────┬──────────────────┐
                      ▼              ▼                  ▼
                 ┌──────────┐  ┌──────────────────┐  ┌────────────────────┐
                 │repayments│  │administrative_fees│  │(self-reference)    │
                 └──────────┘  └──────────────────┘  └────────────────────┘

┌─────────────┐
│ admin_users │
└─────────────┘
```

## Tables

### 1. members

Stores member information and financial summary.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PRIMARY KEY | Unique member identifier |
| name | VARCHAR(255) | NOT NULL | Full name |
| email | VARCHAR(255) | NOT NULL, UNIQUE | Email address (validated) |
| phone | VARCHAR(50) | NOT NULL | Phone number |
| national_id | VARCHAR(100) | NOT NULL, UNIQUE | National ID number |
| address | TEXT | | Physical address |
| password_hash | VARCHAR(255) | NOT NULL | Bcrypt hashed password |
| membership_start_date | DATE | NOT NULL, DEFAULT CURRENT_DATE | Date joined |
| membership_status | membership_status | NOT NULL, DEFAULT 'pending' | Account status |
| approval_date | DATE | | Date status changed to active |
| total_contributions | DECIMAL(15,2) | NOT NULL, DEFAULT 0.00, >= 0 | Cumulative contributions |
| current_savings_balance | DECIMAL(15,2) | NOT NULL, DEFAULT 0.00, >= 0 | Available savings |
| created_at | TIMESTAMP | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Record creation time |
| updated_at | TIMESTAMP | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Last update time |

**Indexes:**
- `idx_members_email` on email
- `idx_members_national_id` on national_id
- `idx_members_status` on membership_status
- `idx_members_start_date` on membership_start_date

**Business Rules:**
- Email must match valid email format
- Total contributions and savings balance cannot be negative
- New members start with 'pending' status
- Approval date is set when status changes to 'active'

---

### 2. admin_users

Stores administrative user accounts.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PRIMARY KEY | Unique admin identifier |
| username | VARCHAR(100) | NOT NULL, UNIQUE | Login username |
| email | VARCHAR(255) | NOT NULL, UNIQUE | Email address (validated) |
| password_hash | VARCHAR(255) | NOT NULL | Bcrypt hashed password |
| role | VARCHAR(50) | NOT NULL, DEFAULT 'admin' | Admin role |
| created_at | TIMESTAMP | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Record creation time |
| updated_at | TIMESTAMP | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Last update time |

**Indexes:**
- `idx_admin_users_username` on username
- `idx_admin_users_email` on email

---

### 3. contributions

Records all member contributions.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PRIMARY KEY | Unique contribution identifier |
| member_id | UUID | NOT NULL, FOREIGN KEY | Reference to members.id |
| amount | DECIMAL(15,2) | NOT NULL, > 0 | Contribution amount |
| contribution_date | DATE | NOT NULL, DEFAULT CURRENT_DATE | Date of contribution |
| payment_method | VARCHAR(100) | | Payment method used |
| payment_reference | VARCHAR(255) | | Payment reference number |
| status | contribution_status | NOT NULL, DEFAULT 'confirmed' | Contribution status |
| contribution_type | contribution_type | NOT NULL, DEFAULT 'regular' | Type of contribution |
| created_at | TIMESTAMP | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Record creation time |

**Indexes:**
- `idx_contributions_member_id` on member_id
- `idx_contributions_date` on contribution_date (DESC)
- `idx_contributions_status` on status

**Foreign Keys:**
- `member_id` → `members.id` (CASCADE DELETE)

**Business Rules:**
- Amount must be greater than zero
- Confirmed contributions update member's total_contributions and current_savings_balance

---

### 4. loans

Tracks loan applications and their lifecycle.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PRIMARY KEY | Unique loan identifier |
| member_id | UUID | NOT NULL, FOREIGN KEY | Reference to members.id |
| requested_amount | DECIMAL(15,2) | NOT NULL, > 0 | Amount requested by member |
| approved_amount | DECIMAL(15,2) | > 0 or NULL | Amount approved by admin |
| loan_purpose | TEXT | NOT NULL | Reason for loan |
| application_date | DATE | NOT NULL, DEFAULT CURRENT_DATE | Date applied |
| approval_date | DATE | | Date approved/rejected |
| admin_notes | TEXT | | Admin comments |
| status | loan_status | NOT NULL, DEFAULT 'pending' | Current loan status |
| processing_fee | DECIMAL(15,2) | >= 0 or NULL | 2% of approved amount |
| tenure_months | INTEGER | IN (6, 12, 24) or NULL | Repayment period |
| monthly_installment | DECIMAL(15,2) | > 0 or NULL | Monthly payment amount |
| disbursement_date | DATE | | Date loan was disbursed |
| expected_completion_date | DATE | | Expected final payment date |
| outstanding_balance | DECIMAL(15,2) | >= 0 or NULL | Remaining balance |
| created_at | TIMESTAMP | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Record creation time |
| updated_at | TIMESTAMP | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Last update time |

**Indexes:**
- `idx_loans_member_id` on member_id
- `idx_loans_status` on status
- `idx_loans_application_date` on application_date (DESC)
- `idx_loans_disbursement_date` on disbursement_date

**Foreign Keys:**
- `member_id` → `members.id` (CASCADE DELETE)

**Business Rules:**
- Requested amount must be > 0
- Tenure must be 6, 12, or 24 months
- Processing fee = 2% of approved_amount
- Monthly installment = (approved_amount + processing_fee) / tenure_months
- Outstanding balance starts at (approved_amount + processing_fee)
- Status changes: pending → approved/rejected → active → completed/defaulted

---

### 5. repayments

Records all loan repayment transactions.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PRIMARY KEY | Unique repayment identifier |
| loan_id | UUID | NOT NULL, FOREIGN KEY | Reference to loans.id |
| payment_date | DATE | NOT NULL, DEFAULT CURRENT_DATE | Date payment made |
| amount_paid | DECIMAL(15,2) | NOT NULL, > 0 | Amount paid |
| payment_reference | VARCHAR(255) | | Payment reference number |
| status | repayment_status | NOT NULL, DEFAULT 'on-time' | Payment status |
| outstanding_balance_after | DECIMAL(15,2) | NOT NULL, >= 0 | Balance after payment |
| created_at | TIMESTAMP | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Record creation time |

**Indexes:**
- `idx_repayments_loan_id` on loan_id
- `idx_repayments_payment_date` on payment_date (DESC)
- `idx_repayments_status` on status

**Foreign Keys:**
- `loan_id` → `loans.id` (CASCADE DELETE)

**Business Rules:**
- Amount paid must be > 0
- Outstanding balance after must be >= 0
- Status 'late' when payment is 7+ days past due
- Loan status changes to 'defaulted' when payment is 30+ days past due
- When outstanding_balance_after = 0, loan status changes to 'completed'

---

### 6. administrative_fees

Tracks fees charged on loans.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PRIMARY KEY | Unique fee identifier |
| loan_id | UUID | NOT NULL, FOREIGN KEY | Reference to loans.id |
| fee_type | VARCHAR(100) | NOT NULL | Type of fee |
| amount | DECIMAL(15,2) | NOT NULL, >= 0 | Fee amount |
| date_charged | DATE | NOT NULL, DEFAULT CURRENT_DATE | Date fee charged |
| status | fee_status | NOT NULL, DEFAULT 'pending' | Fee payment status |
| created_at | TIMESTAMP | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Record creation time |

**Indexes:**
- `idx_admin_fees_loan_id` on loan_id
- `idx_admin_fees_date` on date_charged (DESC)
- `idx_admin_fees_status` on status

**Foreign Keys:**
- `loan_id` → `loans.id` (CASCADE DELETE)

**Business Rules:**
- Amount must be >= 0
- Processing fee record created when loan is approved

---

## ENUM Types

### membership_status
- `pending` - Awaiting admin approval
- `active` - Approved and active member
- `suspended` - Temporarily suspended

### contribution_status
- `pending` - Payment not yet confirmed
- `confirmed` - Payment confirmed
- `failed` - Payment failed

### contribution_type
- `regular` - Regular monthly contribution
- `additional` - Extra contribution

### loan_status
- `pending` - Awaiting admin review
- `approved` - Approved but not yet disbursed
- `rejected` - Application rejected
- `active` - Loan disbursed and being repaid
- `completed` - Fully repaid
- `defaulted` - Payment overdue by 30+ days

### repayment_status
- `on-time` - Paid on or before due date
- `late` - Paid 7+ days after due date
- `missed` - Not paid

### fee_status
- `paid` - Fee has been paid
- `pending` - Fee not yet paid

---

## Triggers

### update_updated_at_column()

Automatically updates the `updated_at` timestamp when records are modified.

**Applied to:**
- members
- admin_users
- loans

---

## Key Relationships

1. **Member → Contributions** (One-to-Many)
   - A member can have multiple contributions
   - Contributions cascade delete with member

2. **Member → Loans** (One-to-Many)
   - A member can have multiple loans
   - Loans cascade delete with member

3. **Loan → Repayments** (One-to-Many)
   - A loan can have multiple repayments
   - Repayments cascade delete with loan

4. **Loan → Administrative Fees** (One-to-Many)
   - A loan can have multiple fees
   - Fees cascade delete with loan

---

## Data Integrity Rules

1. **Referential Integrity**: All foreign keys use CASCADE DELETE
2. **Check Constraints**: Monetary amounts validated at database level
3. **Unique Constraints**: Email and national_id must be unique
4. **Default Values**: Sensible defaults for status fields and timestamps
5. **NOT NULL**: Critical fields cannot be null

---

## Performance Considerations

1. **Indexes**: Created on frequently queried columns
2. **Foreign Key Indexes**: All foreign keys are indexed
3. **Date Indexes**: Descending order for recent-first queries
4. **Status Indexes**: For filtering by status

---

## Migration Management

See `migrations/README.md` for migration instructions.

**Commands:**
```bash
npm run migrate          # Create all tables
npm run migrate:rollback # Drop all tables
```
