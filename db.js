// db.js – MySQL connection helper using mysql2
// Replace the placeholder values below with your actual MySQL server credentials.
// This file exports a `query` function that returns a Promise.

require('dotenv').config();
const mysql = require('mysql2/promise');

// Configuration – uses environment variables with sensible defaults
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'lifelink',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

/**
 * Execute a SQL query.
 * @param {string} sql - The SQL statement (use ? for parameter placeholders).
 * @param {Array<any>} [params] - Optional array of parameters for prepared statements.
 * @returns {Promise<any>} - Resolves with the query result rows.
 */
async function query(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

module.exports = { query };
