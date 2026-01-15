/**
 * Database Seeder Script
 * 
 * Creates demonstration data for the Al-Amanah Cooperative Society system.
 * 
 * Requirements: 16.1, 16.2, 16.3, 16.4, 16.5
 * 
 * Usage:
 *   npm run seed              - Seed data (clears existing data first)
 *   npm run seed -- --no-clear - Seed data without clearing existing data
 */

require('dotenv').config();
const bcrypt = require('bcrypt');
const { pool, query, getClient } = require('../config/database');
const {
  calculateProcessingFee,
  calculateMonthlyInstallment,
  calculateCompletionDate,
  generateRepaymentSchedule
} = require('../utils/loanCalculator');

// Configuration
const SALT_ROUNDS = 10;
const CLEAR_DATA = !process.argv.includes('--no-clear');

/**
 * Helper function to generate a date in the past
 * @param {number} monthsAgo - Number of months in the past
 * @param {number} daysOffset - Additional days offset (can be negative)
 * @returns {Date}
 */
function getDateMonthsAgo(monthsAgo, daysOffset = 0) {
  const date = new Date();
  date.setMonth(date.getMonth() - monthsAgo);
  date.setDate(date.getDate() + daysOffset);
  return date;
}

/**
 * Helper function to generate a random amount within a range
 * @param {number} min - Minimum amount
 * @param {number} max - Maximum amount
 * @returns {number}
 */
function randomAmount(min, max) {
  return Math.round((Math.random() * (max - min) + min) * 100) / 100;
}

/**
 * Clear all existing data from the database
 */
async function clearData() {
  console.log('🗑️  Clearing existing data...');
  
  const client = await getClient();
  try {
    await client.query('BEGIN');
    
    // Delete in order respecting foreign key constraints
    await client.query('DELETE FROM repayments');
    await client.query('DELETE FROM administrative_fees');
    await client.query('DELETE FROM loans');
    await client.query('DELETE FROM contributions');
    await client.query('DELETE FROM members');
    await client.query('DELETE FROM admin_users');
    
    await client.query('COMMIT');
    console.log('✅ Existing data cleared');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Create admin user
 * Requirements: 16.1
 */
async function seedAdminUser() {
  console.log('👤 Creating admin user...');
  
  const passwordHash = await bcrypt.hash('admin123', SALT_ROUNDS);
  
  const sql = `
    INSERT INTO admin_users (username, email, password_hash, role)
    VALUES ($1, $2, $3, $4)
    RETURNING id, username, email, role
  `;
  
  const result = await query(sql, ['admin', 'admin@alamanah.coop', passwordHash, 'admin']);
  console.log(`✅ Admin user created: ${result.rows[0].username}`);
  
  return result.rows[0];
}

/**
 * Create sample members with varying membership durations
 * Requirements: 16.2
 */
async function seedMembers() {
  console.log('👥 Creating sample members...');
  
  const members = [
    // Members with > 6 months membership (eligible for loans)
    { name: 'Ahmad Hassan', email: 'ahmad.hassan@email.com', phone: '+60123456001', national_id: 'IC001234567', monthsAgo: 12, status: 'active' },
    { name: 'Fatimah Abdullah', email: 'fatimah.abdullah@email.com', phone: '+60123456002', national_id: 'IC001234568', monthsAgo: 10, status: 'active' },
    { name: 'Muhammad Yusuf', email: 'muhammad.yusuf@email.com', phone: '+60123456003', national_id: 'IC001234569', monthsAgo: 9, status: 'active' },
    { name: 'Aisha Rahman', email: 'aisha.rahman@email.com', phone: '+60123456004', national_id: 'IC001234570', monthsAgo: 8, status: 'active' },
    { name: 'Ibrahim Malik', email: 'ibrahim.malik@email.com', phone: '+60123456005', national_id: 'IC001234571', monthsAgo: 18, status: 'active' },
    { name: 'Khadijah Omar', email: 'khadijah.omar@email.com', phone: '+60123456006', national_id: 'IC001234572', monthsAgo: 15, status: 'active' },
    { name: 'Yusuf Ali', email: 'yusuf.ali@email.com', phone: '+60123456007', national_id: 'IC001234573', monthsAgo: 7, status: 'active' },
    { name: 'Maryam Ismail', email: 'maryam.ismail@email.com', phone: '+60123456008', national_id: 'IC001234574', monthsAgo: 24, status: 'active' },
    
    // Members with < 6 months membership (not eligible for loans)
    { name: 'Hamza Noor', email: 'hamza.noor@email.com', phone: '+60123456009', national_id: 'IC001234575', monthsAgo: 4, status: 'active' },
    { name: 'Zainab Karim', email: 'zainab.karim@email.com', phone: '+60123456010', national_id: 'IC001234576', monthsAgo: 3, status: 'active' },
    { name: 'Omar Farooq', email: 'omar.farooq@email.com', phone: '+60123456011', national_id: 'IC001234577', monthsAgo: 2, status: 'active' },
    
    // Pending members
    { name: 'Salman Ahmed', email: 'salman.ahmed@email.com', phone: '+60123456012', national_id: 'IC001234578', monthsAgo: 0, status: 'pending' },
    { name: 'Nadia Hussain', email: 'nadia.hussain@email.com', phone: '+60123456013', national_id: 'IC001234579', monthsAgo: 0, status: 'pending' },
    
    // Suspended member
    { name: 'Tariq Rashid', email: 'tariq.rashid@email.com', phone: '+60123456014', national_id: 'IC001234580', monthsAgo: 6, status: 'suspended' },
  ];
  
  const createdMembers = [];
  
  for (const member of members) {
    const passwordHash = await bcrypt.hash('password123', SALT_ROUNDS);
    const membershipStartDate = getDateMonthsAgo(member.monthsAgo);
    const approvalDate = member.status === 'active' ? getDateMonthsAgo(member.monthsAgo, -1) : null;
    
    const sql = `
      INSERT INTO members (name, email, phone, national_id, address, password_hash, membership_start_date, membership_status, approval_date, total_contributions, current_savings_balance)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING *
    `;
    
    const result = await query(sql, [
      member.name,
      member.email,
      member.phone,
      member.national_id,
      `Address for ${member.name}`,
      passwordHash,
      membershipStartDate,
      member.status,
      approvalDate,
      0,
      0
    ]);
    
    createdMembers.push({ ...result.rows[0], monthsAgo: member.monthsAgo });
    console.log(`  ✅ Member: ${member.name} (${member.status}, ${member.monthsAgo} months)`);
  }
  
  console.log(`✅ Created ${createdMembers.length} members`);
  return createdMembers;
}

/**
 * Create sample contributions for each member
 * Requirements: 16.3
 */
async function seedContributions(members) {
  console.log('💰 Creating sample contributions...');
  
  const client = await getClient();
  let totalContributions = 0;
  
  try {
    await client.query('BEGIN');
    
    for (const member of members) {
      // Skip pending members - they shouldn't have contributions yet
      if (member.membership_status === 'pending') continue;
      
      // Generate monthly contributions based on membership duration
      const numContributions = Math.min(member.monthsAgo, 24); // Cap at 24 months
      let memberTotal = 0;
      
      for (let i = 0; i < numContributions; i++) {
        // Vary contribution amounts between 500 and 2000
        const amount = randomAmount(500, 2000);
        const contributionDate = getDateMonthsAgo(numContributions - i - 1, Math.floor(Math.random() * 5));
        
        const sql = `
          INSERT INTO contributions (member_id, amount, contribution_date, payment_method, payment_reference, status, contribution_type)
          VALUES ($1, $2, $3, $4, $5, $6, $7)
        `;
        
        await client.query(sql, [
          member.id,
          amount,
          contributionDate,
          ['bank_transfer', 'cash', 'online'][Math.floor(Math.random() * 3)],
          `REF-${member.id.substring(0, 8)}-${i + 1}`,
          'confirmed',
          i === 0 ? 'regular' : (Math.random() > 0.8 ? 'additional' : 'regular')
        ]);
        
        memberTotal += amount;
        totalContributions++;
      }
      
      // Update member's financial totals
      await client.query(
        'UPDATE members SET total_contributions = $1, current_savings_balance = $2 WHERE id = $3',
        [memberTotal, memberTotal, member.id]
      );
      
      // Store the total for later use
      member.total_contributions = memberTotal;
      member.current_savings_balance = memberTotal;
    }
    
    await client.query('COMMIT');
    console.log(`✅ Created ${totalContributions} contributions`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}


/**
 * Create sample loans in various states
 * Requirements: 16.4
 * 
 * States to create:
 * - 2 pending loans
 * - 3 active loans
 * - 2 completed loans
 * - 1 defaulted loan
 */
async function seedLoans(members) {
  console.log('📋 Creating sample loans...');
  
  const client = await getClient();
  const createdLoans = [];
  
  // Filter eligible members (active status, > 6 months membership)
  const eligibleMembers = members.filter(m => 
    m.membership_status === 'active' && m.monthsAgo >= 6
  );
  
  try {
    await client.query('BEGIN');
    
    // 1. Create 2 PENDING loans
    console.log('  📝 Creating pending loans...');
    for (let i = 0; i < 2; i++) {
      const member = eligibleMembers[i];
      const maxLoanAmount = (member.total_contributions || 5000) * 2;
      const requestedAmount = Math.min(randomAmount(3000, 10000), maxLoanAmount);
      
      const sql = `
        INSERT INTO loans (member_id, requested_amount, loan_purpose, application_date, status, tenure_months)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING *
      `;
      
      const result = await client.query(sql, [
        member.id,
        requestedAmount,
        ['Business expansion', 'Education expenses', 'Medical emergency', 'Home renovation'][i],
        getDateMonthsAgo(0, -Math.floor(Math.random() * 7)), // Within last week
        'pending',
        [6, 12, 24][Math.floor(Math.random() * 3)]
      ]);
      
      createdLoans.push({ ...result.rows[0], type: 'pending' });
      console.log(`    ✅ Pending loan for ${member.name}: RM ${requestedAmount.toFixed(2)}`);
    }
    
    // 2. Create 3 ACTIVE loans
    console.log('  🔄 Creating active loans...');
    for (let i = 2; i < 5; i++) {
      const member = eligibleMembers[i];
      const maxLoanAmount = (member.total_contributions || 5000) * 2;
      const requestedAmount = Math.min(randomAmount(5000, 15000), maxLoanAmount);
      const approvedAmount = requestedAmount * (0.8 + Math.random() * 0.2); // 80-100% of requested
      const tenureMonths = [6, 12, 24][Math.floor(Math.random() * 3)];
      
      // Calculate loan details
      const processingFee = calculateProcessingFee(approvedAmount);
      const monthlyInstallment = calculateMonthlyInstallment(approvedAmount, processingFee, tenureMonths);
      const disbursementDate = getDateMonthsAgo(Math.floor(Math.random() * 3) + 1); // 1-3 months ago
      const expectedCompletionDate = calculateCompletionDate(disbursementDate, tenureMonths);
      const totalAmount = approvedAmount + processingFee;
      
      // Calculate how many payments have been made (based on months since disbursement)
      const monthsSinceDisbursement = Math.floor((new Date() - disbursementDate) / (1000 * 60 * 60 * 24 * 30));
      const paymentsMade = Math.min(monthsSinceDisbursement, Math.floor(tenureMonths * 0.5)); // Up to 50% paid
      const outstandingBalance = totalAmount - (paymentsMade * monthlyInstallment);
      
      const sql = `
        INSERT INTO loans (member_id, requested_amount, approved_amount, loan_purpose, application_date, approval_date, status, processing_fee, tenure_months, monthly_installment, disbursement_date, expected_completion_date, outstanding_balance, admin_notes)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
        RETURNING *
      `;
      
      const applicationDate = new Date(disbursementDate);
      applicationDate.setDate(applicationDate.getDate() - 7); // Applied 7 days before disbursement
      
      const result = await client.query(sql, [
        member.id,
        requestedAmount,
        approvedAmount,
        ['Vehicle purchase', 'Business capital', 'Wedding expenses'][i - 2],
        applicationDate,
        disbursementDate,
        'active',
        processingFee,
        tenureMonths,
        monthlyInstallment,
        disbursementDate,
        expectedCompletionDate,
        outstandingBalance,
        'Approved after verification of employment and contribution history.'
      ]);
      
      createdLoans.push({ 
        ...result.rows[0], 
        type: 'active',
        paymentsMade,
        totalAmount
      });
      console.log(`    ✅ Active loan for ${member.name}: RM ${approvedAmount.toFixed(2)} (${paymentsMade} payments made)`);
    }
    
    // 3. Create 2 COMPLETED loans
    console.log('  ✅ Creating completed loans...');
    for (let i = 5; i < 7; i++) {
      const member = eligibleMembers[i];
      const requestedAmount = randomAmount(3000, 8000);
      const approvedAmount = requestedAmount;
      const tenureMonths = 6; // Short tenure for completed loans
      
      // Calculate loan details
      const processingFee = calculateProcessingFee(approvedAmount);
      const monthlyInstallment = calculateMonthlyInstallment(approvedAmount, processingFee, tenureMonths);
      const disbursementDate = getDateMonthsAgo(8); // 8 months ago
      const expectedCompletionDate = calculateCompletionDate(disbursementDate, tenureMonths);
      
      const sql = `
        INSERT INTO loans (member_id, requested_amount, approved_amount, loan_purpose, application_date, approval_date, status, processing_fee, tenure_months, monthly_installment, disbursement_date, expected_completion_date, outstanding_balance, admin_notes)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
        RETURNING *
      `;
      
      const applicationDate = new Date(disbursementDate);
      applicationDate.setDate(applicationDate.getDate() - 5);
      
      const result = await client.query(sql, [
        member.id,
        requestedAmount,
        approvedAmount,
        ['Emergency fund', 'Equipment purchase'][i - 5],
        applicationDate,
        disbursementDate,
        'completed',
        processingFee,
        tenureMonths,
        monthlyInstallment,
        disbursementDate,
        expectedCompletionDate,
        0, // Fully paid
        'Loan completed successfully. All payments made on time.'
      ]);
      
      createdLoans.push({ 
        ...result.rows[0], 
        type: 'completed',
        paymentsMade: tenureMonths,
        totalAmount: approvedAmount + processingFee
      });
      console.log(`    ✅ Completed loan for ${member.name}: RM ${approvedAmount.toFixed(2)}`);
    }
    
    // 4. Create 1 DEFAULTED loan
    console.log('  ⚠️  Creating defaulted loan...');
    const defaultedMember = eligibleMembers[7];
    const requestedAmount = randomAmount(8000, 12000);
    const approvedAmount = requestedAmount * 0.9;
    const tenureMonths = 12;
    
    // Calculate loan details
    const processingFee = calculateProcessingFee(approvedAmount);
    const monthlyInstallment = calculateMonthlyInstallment(approvedAmount, processingFee, tenureMonths);
    const disbursementDate = getDateMonthsAgo(6); // 6 months ago
    const expectedCompletionDate = calculateCompletionDate(disbursementDate, tenureMonths);
    const totalAmount = approvedAmount + processingFee;
    
    // Only 2 payments made, then defaulted
    const paymentsMade = 2;
    const outstandingBalance = totalAmount - (paymentsMade * monthlyInstallment);
    
    const defaultedSql = `
      INSERT INTO loans (member_id, requested_amount, approved_amount, loan_purpose, application_date, approval_date, status, processing_fee, tenure_months, monthly_installment, disbursement_date, expected_completion_date, outstanding_balance, admin_notes)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      RETURNING *
    `;
    
    const applicationDate = new Date(disbursementDate);
    applicationDate.setDate(applicationDate.getDate() - 10);
    
    const defaultedResult = await client.query(defaultedSql, [
      defaultedMember.id,
      requestedAmount,
      approvedAmount,
      'Business investment',
      applicationDate,
      disbursementDate,
      'defaulted',
      processingFee,
      tenureMonths,
      monthlyInstallment,
      disbursementDate,
      expectedCompletionDate,
      outstandingBalance,
      'Loan defaulted after 30+ days of missed payments. Member contacted multiple times.'
    ]);
    
    createdLoans.push({ 
      ...defaultedResult.rows[0], 
      type: 'defaulted',
      paymentsMade,
      totalAmount
    });
    console.log(`    ⚠️  Defaulted loan for ${defaultedMember.name}: RM ${approvedAmount.toFixed(2)} (${paymentsMade} payments made)`);
    
    await client.query('COMMIT');
    console.log(`✅ Created ${createdLoans.length} loans`);
    
    return createdLoans;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}


/**
 * Create sample repayments for active and completed loans
 * Requirements: 16.5
 */
async function seedRepayments(loans) {
  console.log('💳 Creating sample repayments...');
  
  const client = await getClient();
  let totalRepayments = 0;
  
  try {
    await client.query('BEGIN');
    
    // Process loans that have payments (active, completed, defaulted)
    const loansWithPayments = loans.filter(l => 
      ['active', 'completed', 'defaulted'].includes(l.type) && l.paymentsMade > 0
    );
    
    for (const loan of loansWithPayments) {
      const disbursementDate = new Date(loan.disbursement_date);
      const monthlyInstallment = parseFloat(loan.monthly_installment);
      let remainingBalance = loan.totalAmount;
      
      for (let i = 0; i < loan.paymentsMade; i++) {
        // Calculate due date and payment date
        const dueDate = new Date(disbursementDate);
        dueDate.setMonth(dueDate.getMonth() + i + 1);
        
        // Most payments on time, some late
        const isLate = loan.type === 'defaulted' && i >= 1; // Defaulted loans have late payments
        const paymentDate = new Date(dueDate);
        if (isLate) {
          paymentDate.setDate(paymentDate.getDate() + Math.floor(Math.random() * 10) + 8); // 8-17 days late
        } else {
          paymentDate.setDate(paymentDate.getDate() - Math.floor(Math.random() * 5)); // 0-5 days early
        }
        
        // Calculate remaining balance after this payment
        remainingBalance -= monthlyInstallment;
        const balanceAfter = Math.max(0, remainingBalance);
        
        // Determine status
        let status = 'on-time';
        if (isLate) {
          status = 'late';
        }
        
        const sql = `
          INSERT INTO repayments (loan_id, payment_date, amount_paid, payment_reference, status, outstanding_balance_after)
          VALUES ($1, $2, $3, $4, $5, $6)
        `;
        
        await client.query(sql, [
          loan.id,
          paymentDate,
          monthlyInstallment,
          `PAY-${loan.id.substring(0, 8)}-${i + 1}`,
          status,
          balanceAfter
        ]);
        
        totalRepayments++;
      }
    }
    
    await client.query('COMMIT');
    console.log(`✅ Created ${totalRepayments} repayments`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Create administrative fees for approved loans
 */
async function seedAdministrativeFees(loans) {
  console.log('📄 Creating administrative fees...');
  
  const client = await getClient();
  let totalFees = 0;
  
  try {
    await client.query('BEGIN');
    
    // Process loans that have been approved (active, completed, defaulted)
    const approvedLoans = loans.filter(l => 
      ['active', 'completed', 'defaulted'].includes(l.type)
    );
    
    for (const loan of approvedLoans) {
      const sql = `
        INSERT INTO administrative_fees (loan_id, fee_type, amount, date_charged, status)
        VALUES ($1, $2, $3, $4, $5)
      `;
      
      await client.query(sql, [
        loan.id,
        'processing_fee',
        loan.processing_fee,
        loan.disbursement_date,
        'paid'
      ]);
      
      totalFees++;
    }
    
    await client.query('COMMIT');
    console.log(`✅ Created ${totalFees} administrative fees`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Main seeder function
 */
async function seed() {
  console.log('');
  console.log('🌱 ========================================');
  console.log('   Al-Amanah Cooperative Database Seeder');
  console.log('   ========================================');
  console.log('');
  
  try {
    // Clear existing data if flag is set
    if (CLEAR_DATA) {
      await clearData();
    } else {
      console.log('ℹ️  Skipping data clear (--no-clear flag set)');
    }
    
    console.log('');
    
    // Seed data in order
    const admin = await seedAdminUser();
    console.log('');
    
    const members = await seedMembers();
    console.log('');
    
    await seedContributions(members);
    console.log('');
    
    // Refresh member data after contributions
    const refreshedMembers = [];
    for (const member of members) {
      const result = await query('SELECT * FROM members WHERE id = $1', [member.id]);
      refreshedMembers.push({ ...result.rows[0], monthsAgo: member.monthsAgo });
    }
    
    const loans = await seedLoans(refreshedMembers);
    console.log('');
    
    await seedRepayments(loans);
    console.log('');
    
    await seedAdministrativeFees(loans);
    console.log('');
    
    // Print summary
    console.log('🎉 ========================================');
    console.log('   Seeding Complete!');
    console.log('   ========================================');
    console.log('');
    console.log('   Summary:');
    console.log(`   - Admin user: ${admin.username} (password: admin123)`);
    console.log(`   - Members: ${members.length} total`);
    console.log(`     - Active (>6 months): ${members.filter(m => m.membership_status === 'active' && m.monthsAgo >= 6).length}`);
    console.log(`     - Active (<6 months): ${members.filter(m => m.membership_status === 'active' && m.monthsAgo < 6).length}`);
    console.log(`     - Pending: ${members.filter(m => m.membership_status === 'pending').length}`);
    console.log(`     - Suspended: ${members.filter(m => m.membership_status === 'suspended').length}`);
    console.log(`   - Loans: ${loans.length} total`);
    console.log(`     - Pending: ${loans.filter(l => l.type === 'pending').length}`);
    console.log(`     - Active: ${loans.filter(l => l.type === 'active').length}`);
    console.log(`     - Completed: ${loans.filter(l => l.type === 'completed').length}`);
    console.log(`     - Defaulted: ${loans.filter(l => l.type === 'defaulted').length}`);
    console.log('');
    console.log('   Test Credentials:');
    console.log('   - Admin: admin / admin123');
    console.log('   - Members: [email] / password123');
    console.log('');
    
  } catch (error) {
    console.error('');
    console.error('❌ Seeding failed:', error.message);
    console.error(error.stack);
    process.exit(1);
  } finally {
    // Close the database connection pool
    await pool.end();
  }
}

// Run the seeder
seed();
