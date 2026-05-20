// ============================================================
//  config/db.js  —  MySQL Connection Pool
// ============================================================

const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host:               process.env.DB_HOST     || 'localhost',
  port:               process.env.DB_PORT     || 3306,
  user:               process.env.DB_USER     || 'root',
  password:           process.env.DB_PASSWORD || '',
  database:           process.env.DB_NAME     || 'uits_nextgen',
  waitForConnections: true,
  connectionLimit:    10,         // max simultaneous DB connections
  queueLimit:         0,
  connectTimeout:     10000,      // 10 seconds
  timezone:           '+06:00'    // Bangladesh Standard Time
});

// Test connection on startup
(async () => {
  try {
    const connection = await pool.getConnection();
    console.log('✅  MySQL connected successfully');
    connection.release();
  } catch (err) {
    console.error('❌  MySQL connection failed:', err.message);
    process.exit(1);
  }
})();

module.exports = pool;