// Project-local data, using the already-installed Homebrew server binary.
require('dotenv').config({ quiet: true });
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const mysql = require('mysql2/promise');
const run = promisify(execFile);
const root = path.resolve(__dirname, '..');
const state = path.join(root, '.local-mysql');
const data = path.join(state, 'data');
const log = path.join(state, 'mysql.log');
const port = Number(process.env.DB_PORT || 3306);
const connectionOptions = {
  host: process.env.DB_HOST || '127.0.0.1',
  port,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  connectTimeout: 2000,
};
async function connect() {
  const connection = await mysql.createConnection(connectionOptions);
  const [[info]] = await connection.query('SELECT @@datadir AS directory, VERSION() AS version');
  if (fs.realpathSync(info.directory) !== fs.realpathSync(data)) {
    await connection.end();
    throw Error(
      `Port ${port} belongs to another MySQL instance. Choose another DB_PORT for project-local MySQL.`,
    );
  }
  return { connection, info };
}
async function main() {
  if (process.env.MYSQL_LOCAL !== '1') {
    console.log('Using externally managed MySQL from .env (MYSQL_LOCAL is not 1).');
    return;
  }
  if (!['127.0.0.1', 'localhost'].includes(connectionOptions.host))
    throw Error('Project-local MySQL requires DB_HOST=127.0.0.1.');
  if (connectionOptions.user !== 'root' || connectionOptions.password)
    throw Error(
      'Project-local bootstrap expects local root with an empty DB_PASSWORD. Use MYSQL_LOCAL=0 for a separately configured server.',
    );
  if (!Number.isInteger(port) || port < 1024 || port > 65535)
    throw Error('DB_PORT must be between 1024 and 65535.');
  if (process.argv[2] === 'stop') {
    const { connection } = await connect();
    try {
      await connection.query('SHUTDOWN');
    } finally {
      await connection.end();
    }
    console.log('Project MySQL stopped. Data preserved.');
    return;
  }
  fs.mkdirSync(state, { recursive: true, mode: 0o700 });
  let running;
  try {
    running = await connect();
  } catch (error) {
    if (error.code !== 'ECONNREFUSED') throw error;
  }
  if (!running) {
    let binary = process.env.MYSQLD_PATH;
    if (!binary) {
      const { stdout } = await run('brew', ['--prefix', 'mysql']);
      binary = path.join(stdout.trim(), 'bin/mysqld');
    }
    binary = fs.realpathSync(binary);
    const basedir = path.dirname(path.dirname(binary));
    if (!fs.existsSync(data)) {
      console.log('Initializing a new project data directory using your installed MySQL…');
      await run(
        binary,
        ['--no-defaults', `--basedir=${basedir}`, `--datadir=${data}`, '--initialize-insecure'],
        { timeout: 120000 },
      );
    }
    if (!fs.existsSync(path.join(data, 'mysql')))
      throw Error(
        `Incomplete initialization at ${data}. Inspect it before retrying; no files were deleted.`,
      );
    console.log(`Starting project MySQL at 127.0.0.1:${port}…`);
    await run(
      binary,
      [
        '--no-defaults',
        `--basedir=${basedir}`,
        `--datadir=${data}`,
        '--bind-address=127.0.0.1',
        `--port=${port}`,
        '--mysqlx=OFF',
        `--socket=/tmp/triage-queue-${process.getuid()}-${port}.sock`,
        `--pid-file=${path.join(state, 'mysql.pid')}`,
        `--log-error=${log}`,
        '--daemonize',
      ],
      { timeout: 60000 },
    );
    for (let attempt = 0; attempt < 30; attempt++) {
      try {
        running = await connect();
        break;
      } catch (error) {
        if (error.code !== 'ECONNREFUSED') throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    if (!running) throw Error(`MySQL did not become ready. See ${log}`);
  }
  try {
    const database = process.env.DB_NAME || 'triage_queue';
    if (!/^[A-Za-z0-9_]+$/.test(database))
      throw Error('DB_NAME must contain only letters, digits and underscores.');
    await running.connection.query(
      `CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
    console.log(`Connected to MySQL ${running.info.version}; project data: ${data}`);
  } finally {
    await running.connection.end();
  }
  for (const script of ['db-setup.js', 'db-seed.js']) {
    const { stdout } = await run(process.execPath, [path.join(__dirname, script)], { cwd: root });
    process.stdout.write(stdout);
  }
}
main().catch((error) => {
  console.error('Local MySQL setup failed:', error.message);
  if (fs.existsSync(log))
    console.error(fs.readFileSync(log, 'utf8').split('\n').slice(-15).join('\n'));
  process.exitCode = 1;
});
