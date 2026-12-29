const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');
async function serve(t, db, role = 'lead') {
  const server = createApp(db).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  let cookie = '';
  if (role) {
    const login = await fetch(`http://127.0.0.1:${server.address().port}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        role,
        password: { qa: 'QaDemo123!', lead: 'LeadDemo123!', developer: 'DevDemo123!' }[role],
      }),
    });
    cookie = login.headers.get('set-cookie').split(';')[0];
  }
  return async (path, method = 'GET', body) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };
}
test('rejects invalid issue and ID input before accessing database', async (t) => {
  const request = await serve(t, {});
  const qa = await serve(t, {}, 'qa');
  assert.equal((await qa('/issues', 'POST', { title: ' ' })).status, 400);
  assert.equal((await request('/sprints/1e2/issues')).status, 400);
  assert.equal((await request('/issues?limit=101')).status, 400);
  assert.equal(
    (await request('/issues/1/triage', 'PATCH', { assignee_id: 0, sprint_id: 1 })).status,
    400,
  );
});
test('creates issue with parameterized user input', async (t) => {
  const calls = [];
  const title = "Bug ' ; DROP TABLE issues";
  const request = await serve(
    t,
    {
      execute: async (sql, params) => {
        calls.push([sql, params]);
        return calls.length === 1 ? [{ insertId: 7 }] : [[{ id: 7, title }]];
      },
    },
    'qa',
  );
  const result = await request('/issues', 'POST', { title, description: 'Reproduce this bug' });
  assert.equal(result.status, 201);
  assert.equal(result.body.id, 7);
  assert.deepEqual(calls[0][1], [title, 'Reproduce this bug', 'medium']);
  assert.ok(!calls[0][0].includes(title));
});
test('rolls back invalid assignment and releases connection', async (t) => {
  const events = [];
  const connection = {
    beginTransaction: async () => events.push('begin'),
    execute: async (sql) => (sql.includes('FROM issues') ? [[{ id: 1 }]] : [[]]),
    rollback: async () => events.push('rollback'),
    release: () => events.push('release'),
  };
  const request = await serve(t, { getConnection: async () => connection });
  assert.equal(
    (await request('/issues/1/triage', 'PATCH', { assignee_id: 1, sprint_id: 1 })).status,
    400,
  );
  assert.deepEqual(events, ['begin', 'rollback', 'release']);
});
test('health reports database outage without leaking details', async (t) => {
  const request = await serve(t, {
    query: async () => {
      throw Error('private database detail');
    },
  });
  assert.deepEqual(await request('/api/health'), {
    status: 503,
    body: { status: 'unavailable', database: 'disconnected' },
  });
});

test('unauthenticated access and incorrect password are rejected', async (t) => {
  const request = await serve(t, {}, null);
  assert.equal((await request('/issues')).status, 401);
  assert.equal(
    (await request('/auth/login', 'POST', { role: 'lead', password: 'wrong' })).status,
    401,
  );
});
test('only QA may report; only Lead may triage', async (t) => {
  const lead = await serve(t, {}, 'lead');
  assert.equal(
    (await lead('/issues', 'POST', { title: 'Forbidden', description: 'Forbidden' })).status,
    403,
  );
  const qa = await serve(t, {}, 'qa');
  assert.equal((await qa('/issues/1/triage', 'PATCH', {})).status, 403);
  const dev = await serve(t, {}, 'developer');
  assert.equal((await dev('/issues', 'POST', {})).status, 403);
  assert.equal((await dev('/issues/1/triage', 'PATCH', {})).status, 403);
});
test('developer list is scoped to configured active developer', async (t) => {
  const request = await serve(
    t,
    {
      query: async (sql, params) => {
        assert.ok(sql.includes('i.assignee_id = (SELECT id FROM team_members'));
        assert.ok(sql.includes('active = TRUE'));
        assert.equal(params[1], process.env.DEVELOPER_EMAIL || 'developer@example.test');
        return [[]];
      },
    },
    'developer',
  );
  assert.equal((await request('/issues?status=triaged')).status, 200);
});
test('logout revokes session', async (t) => {
  const request = await serve(t, {});
  assert.equal((await request('/auth/me')).status, 200);
  assert.equal((await request('/auth/logout', 'POST')).status, 200);
  assert.equal((await request('/auth/me')).status, 401);
});
