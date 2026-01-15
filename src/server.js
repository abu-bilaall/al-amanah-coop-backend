require('dotenv').config();

const app = require('./app');
const { pool } = require('./config/database');

const PORT = process.env.PORT || 3000;

// Required environment variables for the application to function
const requiredEnvVars = [
  'DB_HOST',
  'DB_NAME', 
  'DB_USER',
  'DB_PASSWORD',
  'JWT_SECRET',
];

/**
 * Validate that all required environment variables are set
 * @returns {string[]} Array of missing variable names
 */
const validateEnvironment = () => {
  const missing = requiredEnvVars.filter(varName => !process.env[varName]);
  return missing;
};

/**
 * Test database connection
 * @returns {Promise<boolean>} True if connection successful
 */
const testDatabaseConnection = async () => {
  try {
    await pool.query('SELECT NOW()');
    return true;
  } catch (error) {
    throw new Error(`Database connection failed: ${error.message}`);
  }
};

/**
 * Start the Express server
 */
const startServer = async () => {
  // Validate environment variables
  const missingEnvVars = validateEnvironment();
  if (missingEnvVars.length > 0) {
    console.error('❌ Missing required environment variables:', missingEnvVars.join(', '));
    console.error('Please create a .env file based on .env.example');
    process.exit(1);
  }

  // Test database connection
  try {
    await testDatabaseConnection();
    console.log('✅ Database connection successful');
  } catch (error) {
    console.error('❌', error.message);
    process.exit(1);
  }

  // Start HTTP server
  const server = app.listen(PORT, () => {
    console.log(`🚀 Server is running on port ${PORT}`);
    console.log(`📍 Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`💚 Health check: http://localhost:${PORT}/health`);
    console.log(`📚 API base URL: http://localhost:${PORT}/api/v1`);
  });

  // Graceful shutdown handler
  const gracefulShutdown = (signal) => {
    console.log(`\n📴 Received ${signal}, closing server gracefully...`);
    
    server.close(() => {
      console.log('✅ HTTP server closed');
      
      pool.end(() => {
        console.log('✅ Database pool closed');
        console.log('👋 Goodbye!');
        process.exit(0);
      });
    });
    
    // Force shutdown after 10 seconds if graceful shutdown fails
    setTimeout(() => {
      console.error('⚠️ Could not close connections in time, forcefully shutting down');
      process.exit(1);
    }, 10000);
  };

  // Handle shutdown signals
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));

  // Handle uncaught exceptions
  process.on('uncaughtException', (error) => {
    console.error('❌ Uncaught Exception:', error);
    gracefulShutdown('uncaughtException');
  });

  // Handle unhandled promise rejections
  process.on('unhandledRejection', (reason, promise) => {
    console.error('❌ Unhandled Rejection at:', promise, 'reason:', reason);
    gracefulShutdown('unhandledRejection');
  });
};

// Start the server
startServer();
