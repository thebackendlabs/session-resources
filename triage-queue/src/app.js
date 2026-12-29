const express = require('express');
const cors = require('cors');
const path = require('node:path');
const { createAuth } = require('./auth');

function createApp(db) {
  const app = express();
  app.disable('x-powered-by');

  app.use(cors({ origin: process.env.CORS_ORIGIN || 'http://localhost:3000' }));
  app.use(express.json({ limit: '64kb' }));

  const fail = (status, message) => Object.assign(new Error(message), { status });
  const id = (value) => {
    if (
      !/^[1-9]\d*$/.test(String(value)) ||
      !Number.isSafeInteger(Number(value)) ||
      Number(value) > 4294967295
    ) {
      throw fail(400, 'IDs must be positive integers.');
    }
    return Number(value);
  };

  const pagination = (query) => {
    const limit = query.limit === undefined ? 50 : id(query.limit);
    const offset = query.offset === undefined || query.offset === '0' ? 0 : id(query.offset);
    if (limit > 100) throw fail(400, 'limit must be between 1 and 100.');
    return [limit, offset];
  };

  app.use(express.static(path.join(__dirname, '../public')));

  app.get('/api/health', async (req, res) => {
    try {
      await db.query('SELECT 1');
      res.json({ status: 'OK', database: 'connected' });
    } catch {
      res.status(503).json({ status: 'unavailable', database: 'disconnected' });
    }
  });

  const auth = createAuth();
  app.use('/auth', auth.router);
  app.use(auth.requireUser);

  app.post('/issues', auth.allow('qa'), async (req, res) => {
    // const { title, description, priority = 'medium' } = req.body || {};
    // if (typeof title !== 'string' || !title.trim() || title.trim().length > 200)
    //   throw fail(400, 'title must contain 1–200 characters.');
    // if (
    //   typeof description !== 'string' ||
    //   !description.trim() ||
    //   Buffer.byteLength(description.trim()) > 60000
    // )
    //   throw fail(400, 'description is required and must be at most 60000 bytes.');
    // if (!['low', 'medium', 'high', 'critical'].includes(priority))
    //   throw fail(400, 'Invalid priority.');
    // const [result] = await db.execute(
    //   'INSERT INTO issues (title, description, priority) VALUES (?, ?, ?)',
    //   [title.trim(), description.trim(), priority],
    // );
    // const [rows] = await db.execute(
    //   'SELECT i.*, t.name AS assignee_name FROM issues i LEFT JOIN team_members t ON t.id = i.assignee_id WHERE i.id = ?',
    //   [result.insertId],
    // );
    // res.status(201).json(rows[0]);
  });

  app.get('/issues', async (req, res) => {
    const [limit, offset] = pagination(req.query);
    const status = req.query.status || 'open';
    if (!['open', 'triaged'].includes(status)) throw fail(400, 'Invalid status.');
    if (req.user.role === 'developer') {
      const [rows] = await db.query(
        "SELECT i.*, t.name AS assignee_name FROM issues i LEFT JOIN team_members t ON t.id = i.assignee_id WHERE i.status = ? AND i.assignee_id = (SELECT id FROM team_members WHERE email = ? AND active = TRUE AND role = 'developer') ORDER BY i.created_at, i.id LIMIT ? OFFSET ?",
        [status, process.env.DEVELOPER_EMAIL || 'developer@example.test', limit, offset],
      );
      return res.json(rows);
    }
    const [rows] = await db.query(
      'SELECT i.*, t.name AS assignee_name FROM issues i LEFT JOIN team_members t ON t.id = i.assignee_id WHERE i.status = ? ORDER BY i.created_at, i.id LIMIT ? OFFSET ?',
      [status, limit, offset],
    );
    res.json(rows);
  });

  app.get('/sprints/:id/issues', async (req, res) => {
    // const sprintId = id(req.params.id);
    // const [limit, offset] = pagination(req.query);
    // const [sprints] = await db.execute('SELECT id FROM sprints WHERE id = ?', [sprintId]);
    // if (!sprints.length) throw fail(404, 'Sprint not found.');
    // if (req.user.role === 'developer') {
    //   const [rows] = await db.query(
    //     "SELECT i.*, t.name AS assignee_name FROM issues i LEFT JOIN team_members t ON t.id = i.assignee_id WHERE i.sprint_id = ? AND i.assignee_id = (SELECT id FROM team_members WHERE email = ? AND active = TRUE AND role = 'developer') ORDER BY i.created_at, i.id LIMIT ? OFFSET ?",
    //     [sprintId, process.env.DEVELOPER_EMAIL || 'developer@example.test', limit, offset],
    //   );
    //   return res.json(rows);
    // }
    // const [rows] = await db.query(
    //   'SELECT i.*, t.name AS assignee_name FROM issues i LEFT JOIN team_members t ON t.id = i.assignee_id WHERE i.sprint_id = ? ORDER BY i.created_at, i.id LIMIT ? OFFSET ?',
    //   [sprintId, limit, offset],
    // );
    // res.json(rows);
  });

  app.get('/team-members', async (req, res) => {
    // const [rows] = await db.query(
    //   "SELECT id, name FROM team_members WHERE active = TRUE AND role = 'developer' ORDER BY name, id",
    // );
    // res.json(rows);
  });

  app.get('/sprints', async (req, res) => {
    // const [rows] = await db.query('SELECT * FROM sprints ORDER BY start_date DESC, id DESC');
    // res.json(rows);
  });

  app.patch('/issues/:id/triage', auth.allow('lead'), async (req, res) => {
    // const issueId = id(req.params.id);
    // const assigneeId = id(req.body?.assignee_id);
    // const sprintId = id(req.body?.sprint_id);
    // const connection = await db.getConnection();
    // try {
    //   await connection.beginTransaction();
    //   const [issues] = await connection.execute('SELECT id FROM issues WHERE id = ? FOR UPDATE', [
    //     issueId,
    //   ]);
    //   if (!issues.length) throw fail(404, 'Issue not found.');
    //   const [members] = await connection.execute(
    //     "SELECT id FROM team_members WHERE id = ? AND role = 'developer' AND active = TRUE FOR SHARE",
    //     [assigneeId],
    //   );
    //   if (!members.length) throw fail(400, 'Assignee must be an active developer.');
    //   const [sprints] = await connection.execute('SELECT id FROM sprints WHERE id = ? FOR SHARE', [
    //     sprintId,
    //   ]);
    //   if (!sprints.length) throw fail(400, 'Sprint not found.');
    //   await connection.execute(
    //     "UPDATE issues SET assignee_id = ?, sprint_id = ?, status = 'triaged' WHERE id = ?",
    //     [assigneeId, sprintId, issueId],
    //   );
    //   const [rows] = await connection.execute(
    //     'SELECT i.*, t.name AS assignee_name FROM issues i LEFT JOIN team_members t ON t.id = i.assignee_id WHERE i.id = ?',
    //     [issueId],
    //   );
    //   await connection.commit();
    //   res.json(rows[0]);
    // } catch (error) {
    //   await connection.rollback();
    //   throw error;
    // } finally {
    //   connection.release();
    // }
  });

  app.use((req, res) => res.status(404).json({ error: 'Route not found.' }));
  app.use((error, req, res, next) => {
    const status = error.status >= 400 && error.status < 500 ? error.status : 500;
    if (status === 500) console.error(error);
    res.status(status).json({ error: status === 500 ? 'Internal server error.' : error.message });
  });

  return app;
}

module.exports = { createApp };
