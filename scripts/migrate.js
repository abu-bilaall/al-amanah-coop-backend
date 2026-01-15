const fs = require('fs');
const path = require('path');
const { pool } = require('../src/config/database');

/**
 * Database Migration Runner
 * Executes SQL migration files in the migrations directory
 */

const MIGRATIONS_DIR = path.join(__dirname, '../migrations');

async function runMigration(filename) {
  const filePath = path.join(MIGRATIONS_DIR, filename);
  
  console.log(`\n📄 Reading migration file: ${filename}`);
  
  try {
    const sql = fs.readFileSync(filePath, 'utf8');
    
    console.log(`⚙️  Executing migration: ${filename}`);
    await pool.query(sql);
    
    console.log(`✅ Successfully executed: ${filename}`);
    return true;
  } catch (error) {
    console.error(`❌ Error executing ${filename}:`, error.message);
    throw error;
  }
}

async function migrate() {
  console.log('🚀 Starting database migration...\n');
  
  try {
    // Test database connection
    await pool.query('SELECT NOW()');
    console.log('✅ Database connection successful\n');
    
    // Get command line argument for specific migration or run all
    const args = process.argv.slice(2);
    const command = args[0];
    
    if (command === 'rollback') {
      // Run rollback migration
      console.log('⚠️  Running rollback migration...');
      await runMigration('000_rollback_initial_schema.sql');
    } else if (command === 'up') {
      // Run forward migration
      console.log('⬆️  Running forward migration...');
      await runMigration('001_initial_schema.sql');
    } else {
      // Default: run forward migration
      console.log('⬆️  Running forward migration (default)...');
      await runMigration('001_initial_schema.sql');
    }
    
    console.log('\n🎉 Migration completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('\n💥 Migration failed:', error);
    process.exit(1);
  }
}

// Run migration
migrate();
