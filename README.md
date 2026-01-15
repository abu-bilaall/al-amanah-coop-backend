# Al-Amanah Cooperative Society Backend API

A REST API for managing a financial cooperative society, built with Express.js and PostgreSQL. The system enables members to track their savings, apply for loans based on their contribution history, and manage repayments. Administrators can review loan applications, monitor financial health, and generate reports.

## Features

- **Member Management**: Registration, authentication, profile management
- **Contribution Tracking**: Record and track member contributions with full history
- **Loan Processing**: Application, eligibility validation, approval workflow
- **Repayment Management**: Track repayments, generate schedules, monitor status
- **Administrative Oversight**: Member approval, loan review, financial reporting
- **Role-Based Access Control**: Separate member and admin permissions
- **Comprehensive Reporting**: Contributions, loans, repayments, defaulters, cooperative balance

## Technology Stack

| Component | Technology |
|-----------|------------|
| Runtime | Node.js (v18+) |
| Framework | Express.js 5.x |
| Database | PostgreSQL 12+ |
| Authentication | JWT (jsonwebtoken) |
| Password Hashing | bcrypt |
| Validation | express-validator |
| Security | helmet, cors |
| Testing | Jest, fast-check |

## Prerequisites

- Node.js v18 or higher
- PostgreSQL 12 or higher
- npm or yarn

## Installation

1. **Clone the repository and navigate to the backend directory:**
   ```bash
   cd backend
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Create environment configuration:**
   ```bash
   cp .env.example .env
   ```

4. **Configure environment variables** (see [Environment Variables](#environment-variables) section)

5. **Create the database:**
   ```bash
   createdb al_amanah_coop
   ```

6. **Run database migrations:**
   ```bash
   npm run migrate
   ```

7. **Seed demo data (optional):**
   ```bash
   npm run seed
   ```

## Environment Variables

Create a `.env` file with the following variables:

```env
# Database Configuration
DATABASE_URL=postgresql://user:password@localhost:5432/al_amanah_coop
DB_HOST=localhost
DB_PORT=5432
DB_NAME=al_amanah_coop
DB_USER=your_db_user
DB_PASSWORD=your_db_password

# JWT Configuration
JWT_SECRET=your-secret-key-change-this-in-production
JWT_EXPIRATION=24h

# Application Configuration
NODE_ENV=development
PORT=3000

# Optional: For production
# CORS_ORIGIN=https://yourdomain.com
```

> ⚠️ **Security Note**: Never commit your `.env` file. Use strong, unique values for `JWT_SECRET` in production.

## Database Setup

### Running Migrations

```bash
# Apply migrations
npm run migrate

# Rollback migrations
npm run migrate:rollback
```

### Seeding Demo Data

The seeder creates sample data for testing and demonstration:

```bash
# Clear existing data and seed fresh
npm run seed

# Append to existing data (no clear)
npm run seed:append
```

**Demo data includes:**
- 1 admin user (username: `admin`, password: `Admin123!`)
- 10-15 sample members with varying membership durations
- Sample contributions with realistic amounts and dates
- Sample loans in various states (pending, active, completed, defaulted)
- Sample repayments for active and completed loans

## Running the Application

### Development Mode
```bash
npm run dev
```

### Production Mode
```bash
npm start
```

The server starts on `http://localhost:3000` (or the port specified in `.env`).

### Health Check
```bash
curl http://localhost:3000/health
```

## API Documentation

All API endpoints are prefixed with `/api/v1`.

### Authentication Endpoints

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| POST | `/auth/register` | Register a new member | No |
| POST | `/auth/login` | Member login | No |
| POST | `/auth/admin/login` | Admin login | No |

### Member Endpoints

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | `/members/profile` | Get member profile | Yes |
| PUT | `/members/profile` | Update member profile | Yes |
| GET | `/members/dashboard` | Get financial dashboard | Yes |

### Contribution Endpoints

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| POST | `/contributions` | Record a contribution | Yes |
| GET | `/contributions/history` | Get contribution history | Yes |
| GET | `/contributions/summary` | Get contribution summary | Yes |

### Loan Endpoints

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| POST | `/loans/apply` | Apply for a loan | Yes |
| GET | `/loans` | Get member's loans | Yes |
| GET | `/loans/:id` | Get loan details | Yes |
| GET | `/loans/:id/repayment-schedule` | Get repayment schedule | Yes |
| POST | `/loans/:id/repay` | Record a repayment | Yes |

### Admin Member Management

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | `/admin/members` | List all members | Admin |
| GET | `/admin/members/:id` | Get member details | Admin |
| PUT | `/admin/members/:id/status` | Update member status | Admin |
| GET | `/admin/members/:id/financial-summary` | Get financial summary | Admin |

### Admin Loan Management

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | `/admin/loans` | List all loans | Admin |
| GET | `/admin/loans/pending` | Get pending loans | Admin |
| PUT | `/admin/loans/:id/review` | Approve/reject loan | Admin |
| GET | `/admin/loans/:id` | Get loan details | Admin |

### Admin Repayment Tracking

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | `/admin/repayments/upcoming` | Get upcoming repayments | Admin |
| GET | `/admin/repayments/overdue` | Get overdue repayments | Admin |
| GET | `/admin/repayments/on-track` | Get on-track repayments | Admin |

### Admin Financial Reports

| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | `/admin/reports/contributions` | Contributions report | Admin |
| GET | `/admin/reports/loans` | Loans report | Admin |
| GET | `/admin/reports/repayments` | Repayments report | Admin |
| GET | `/admin/reports/defaulters` | Defaulters report | Admin |
| GET | `/admin/reports/cooperative-balance` | Cooperative balance | Admin |


## Authentication Flow

### Member Authentication

1. **Register**: POST `/api/v1/auth/register` with member details
   - Creates account with `pending` status
   - Admin must approve before member can access loans

2. **Login**: POST `/api/v1/auth/login` with email and password
   - Returns JWT token valid for 24 hours

3. **Use Token**: Include in Authorization header
   ```
   Authorization: Bearer <token>
   ```

### Admin Authentication

1. **Login**: POST `/api/v1/auth/admin/login` with username and password
   - Returns JWT token with admin role

2. **Access Admin Endpoints**: Use token in Authorization header
   - Admin tokens can access both member and admin endpoints

### Token Structure

```json
{
  "id": "uuid",
  "email": "user@example.com",
  "role": "member" | "admin"
}
```

## Business Rules

### Loan Eligibility

A member is eligible for a loan when ALL conditions are met:

| Rule | Requirement |
|------|-------------|
| Membership Duration | Active for at least 6 months |
| Maximum Amount | Cannot exceed 2× total contributions |
| Member Status | Must be "active" |
| Existing Loans | No active loans |

### Loan Calculations

| Calculation | Formula |
|-------------|---------|
| Processing Fee | 2% of approved amount |
| Monthly Installment | (Approved Amount + Processing Fee) ÷ Tenure Months |
| Total Repayment | Approved Amount + Processing Fee |

**Available Tenures**: 6, 12, or 24 months

### Repayment Status

| Status | Condition |
|--------|-----------|
| On-time | Paid by due date |
| Late | 7+ days past due date |
| Defaulted | 30+ days past due date |

### Member Status Transitions

```
pending → active (admin approval)
active → suspended (admin action)
suspended → active (admin action)
```

## Testing

### Run All Tests
```bash
npm test
```

### Run Tests in Watch Mode
```bash
npm run test:watch
```

### Run Unit Tests Only
```bash
npm run test:unit
```

### Run Property-Based Tests Only
```bash
npm run test:property
```

### Test Coverage

Tests are configured to maintain minimum 70% coverage across:
- Branches
- Functions
- Lines
- Statements

Coverage reports are generated in the `coverage/` directory.

### Testing Strategy

The project uses a dual testing approach:

1. **Unit Tests** (Jest)
   - Test specific examples and edge cases
   - Validate error conditions
   - Co-located with source files (`.test.js` suffix)

2. **Property-Based Tests** (fast-check)
   - Verify universal properties across many inputs
   - Minimum 100 iterations per property
   - Tagged with feature and property references

## Project Structure

```
backend/
├── .kiro/
│   └── specs/              # Feature specifications
├── coverage/               # Test coverage reports
├── docs/                   # Additional documentation
│   └── DATABASE_SCHEMA.md
├── migrations/             # Database migrations
│   ├── 000_rollback_initial_schema.sql
│   ├── 001_initial_schema.sql
│   └── README.md
├── scripts/
│   └── migrate.js          # Migration runner
├── src/
│   ├── config/
│   │   └── database.js     # Database connection pool
│   ├── controllers/        # Request handlers
│   │   ├── adminController.js
│   │   ├── authController.js
│   │   ├── contributionController.js
│   │   ├── loanController.js
│   │   └── memberController.js
│   ├── middleware/         # Express middleware
│   │   └── auth.js         # JWT authentication
│   ├── models/             # Data access layer
│   │   ├── AdminUser.js
│   │   ├── Contribution.js
│   │   ├── Loan.js
│   │   ├── Member.js
│   │   └── Repayment.js
│   ├── routes/             # API route definitions
│   │   ├── adminRoutes.js
│   │   ├── authRoutes.js
│   │   ├── contributionRoutes.js
│   │   ├── loanRoutes.js
│   │   └── memberRoutes.js
│   ├── seeders/
│   │   └── demoData.js     # Demo data seeder
│   ├── utils/              # Helper functions
│   │   ├── dateHelpers.js
│   │   ├── eligibilityChecker.js
│   │   ├── errors.js
│   │   └── loanCalculator.js
│   ├── app.js              # Express app setup
│   └── server.js           # Server entry point
├── .env.example            # Environment template
├── package.json
└── README.md
```

## Development Workflow

1. **Create feature branch** from `main`
2. **Write tests** before implementation (TDD approach)
3. **Implement feature** following MVC architecture
4. **Run tests** to ensure all pass
5. **Check coverage** meets thresholds
6. **Commit** with meaningful messages
7. **Create pull request** for review

### Code Style Guidelines

- Use meaningful variable and function names
- Add JSDoc comments for public functions
- Follow Express.js best practices
- Use async/await for asynchronous operations
- Handle errors with custom error classes
- Use database transactions for multi-step operations

## Error Handling

### Error Response Format

All errors return a consistent JSON structure:

```json
{
  "error": {
    "message": "Human-readable error description",
    "code": "ERROR_CODE",
    "details": {}
  }
}
```

### HTTP Status Codes

| Code | Meaning | Example |
|------|---------|---------|
| 400 | Bad Request | Invalid input, validation errors |
| 401 | Unauthorized | Missing/invalid token |
| 403 | Forbidden | Insufficient permissions |
| 404 | Not Found | Resource doesn't exist |
| 409 | Conflict | Duplicate email, active loan exists |
| 500 | Server Error | Database failure |

## Security Considerations

- Passwords hashed with bcrypt (salt rounds ≥ 10)
- JWT secrets stored in environment variables
- SQL injection prevented via parameterized queries
- Input validation on all endpoints
- Helmet middleware for HTTP security headers
- CORS configured for allowed origins

## Future Enhancements

- [ ] Payment gateway integration (Paystack/Flutterwave)
- [ ] Email/SMS notifications
- [ ] Automated late payment detection job
- [ ] Audit logging for admin actions
- [ ] File uploads for loan documentation
- [ ] Multi-currency support
- [ ] Loan guarantor system
- [ ] Mobile app integration
- [ ] Two-factor authentication
- [ ] Rate limiting for API endpoints

## License

ISC
