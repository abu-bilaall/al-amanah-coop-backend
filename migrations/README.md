# Database Migrations

This directory contains SQL migration files for the Al-Amanah Cooperative Society database schema.

## Migration Files

- `001_initial_schema.sql` - Creates all tables, indexes, constraints, and triggers for the initial database schema
- `000_rollback_initial_schema.sql` - Drops all tables and types (rollback for initial schema)

## Running Migrations

### Prerequisites

1. Ensure PostgreSQL is installed and running
2. Create the database:
   ```bash
   createdb al_amanah_coop
   ```
   Or using psql:
   ```sql
   CREATE DATABASE al_amanah_coop;
   ```

3. Configure environment variables in `.env`:
   ```
   DB_HOST=localhost
   DB_PORT=5432
   DB_NAME=al_amanah_coop
   DB_USER=your_username
   DB_PASSWORD=your_password
   ```

### Execute Migration

To run the forward migration (create all tables):
```bash
npm run migrate
```

Or directly:
```bash
node scripts/migrate.js up
```

### Rollback Migration

To rollback (drop all tables):
```bash
npm run migrate:rollback
```

Or directly:
```bash
node scripts/migrate.js rollback
```

## Database Schema Overview

### Tables Created

1. **members** - Member accounts and financial summary
2. **admin_users** - Administrative user accounts
3. **contributions** - Member contribution records
4. **loans** - Loan applications and lifecycle tracking
5. **repayments** - Loan repayment transactions
6. **administrative_fees** - Fees charged on loans

### Key Features

- **UUID Primary Keys** - All tables use UUID for primary keys
- **Foreign Key Constraints** - Proper relationships with CASCADE delete
- **Check Constraints** - Data validation at database level
- **Indexes** - Optimized for common queries
- **Triggers** - Automatic `updated_at` timestamp updates
- **ENUM Types** - Type-safe status fields

### ENUM Types

- `membership_status`: pending, active, suspended
- `contribution_status`: pending, confirmed, failed
- `contribution_type`: regular, additional
- `loan_status`: pending, approved, rejected, active, completed, defaulted
- `repayment_status`: on-time, late, missed
- `fee_status`: paid, pending

## Verification

After running migrations, verify the schema:

```bash
psql -d al_amanah_coop -c "\dt"  # List tables
psql -d al_amanah_coop -c "\dT"  # List types
```

Or connect to the database and inspect:
```sql
-- List all tables
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public';

-- Check table structure
\d members
\d loans
\d contributions
```

## Notes

- The migration script uses the database configuration from `src/config/database.js`
- All tables include `created_at` timestamps
- Tables with mutable data include `updated_at` timestamps with automatic triggers
- Foreign keys use CASCADE delete to maintain referential integrity
- All monetary amounts use DECIMAL(15, 2) for precision
