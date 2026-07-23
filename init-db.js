// init-db.js – creates the database and a sample `patients` table if they don't exist
require('dotenv').config();
const mysql = require('mysql2/promise');

const config = {
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  // No database yet – we will create it
  waitForConnections: true,
  connectionLimit: 5,
  queueLimit: 0,
};

(async () => {
  try {
    // Connect without specifying database
    const connection = await mysql.createConnection(config);
    const dbName = process.env.DB_NAME || 'lifelink';
    // Create database if missing
    await connection.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\``);
    console.log(`✅ Database \"${dbName}\" ensured`);
    // Switch to the new DB
    await connection.changeUser({ database: dbName });
    // Create patients table
    const createTableSQL = `
      CREATE TABLE IF NOT EXISTS patients (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        dob DATE,
        phone VARCHAR(30)
      ) ENGINE=InnoDB;
    `;
    await connection.query(createTableSQL);
    console.log('✅ Table \"patients\" ensured');
    // Insert sample rows (ignore duplicates)
    const sampleSQL = `INSERT INTO patients (name, dob, phone) VALUES
      ('Alice','1990-04-12','555-1234'),
      ('Bob','1985-11-03','555-9876')
      ON DUPLICATE KEY UPDATE name=VALUES(name);`;
    await connection.query(sampleSQL);
    console.log('✅ Sample data inserted');
    await connection.end();
  } catch (err) {
    console.error('❌ DB init error:', err);
    process.exit(1);
  }
})();
