const fs = require('node:fs');
const path = require('node:path');
const pool = require('../src/db');
(async () => {
  try {
    const sql = fs.readFileSync(path.join(__dirname, '../database/schema.sql'), 'utf8');
    for (const statement of sql.split(';').filter((s) => s.trim())) await pool.query(statement);
    console.log('Database schema ready.');
  } catch (error) {
    console.error('Database setup failed:', error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
