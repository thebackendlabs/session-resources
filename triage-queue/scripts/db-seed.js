const pool = require('../src/db');
(async () => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute(
      "INSERT INTO team_members (name, email, role) VALUES ('Demo Developer', 'developer@example.test', 'developer') ON DUPLICATE KEY UPDATE email = email",
    );
    await connection.execute(
      "INSERT INTO sprints (name, start_date, end_date) SELECT 'Demo Sprint', CURDATE(), DATE_ADD(CURDATE(), INTERVAL 14 DAY) WHERE NOT EXISTS (SELECT 1 FROM sprints WHERE name = 'Demo Sprint')",
    );
    await connection.commit();
    console.log('Demo developer and sprint ready.');
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
})()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
