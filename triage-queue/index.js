const pool = require('./src/db');
const { createApp } = require('./src/app');
const port = Number(process.env.PORT || 5000);

async function main() {
  await pool.query('SELECT 1');

  const server = createApp(pool).listen(port, '127.0.0.1', () => {
    console.log(`Triage Queue API running at http://localhost:${port}`);
  });

  server.on('error', async (error) => {
    console.error('HTTP server failed:', error.message);
    await pool.end();
    process.exitCode = 1;
  });

  let stopping = false;
  const stop = () => {
    if (stopping) return;
    stopping = true;
    const timer = setTimeout(() => process.exit(1), 10000);
    timer.unref();
    server.close(async () => {
      await pool.end();
      clearTimeout(timer);
    });
  };

  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

main().catch(async (error) => {
  console.error('Startup failed. Check MySQL and .env:', error.message);
  // await pool.end();
  // process.exitCode = 1;
});
