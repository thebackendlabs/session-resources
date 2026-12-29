const assert = require('node:assert/strict');
const pool = require('../src/db');
const { createApp } = require('../src/app');
(async () => {
  let server;
  let issueId;
  try {
    const [members] = await pool.query(
      "SELECT id FROM team_members WHERE email = 'developer@example.test'",
    );
    const [sprints] = await pool.query(
      "SELECT id FROM sprints WHERE name = 'Demo Sprint' ORDER BY id LIMIT 1",
    );
    assert.ok(members.length && sprints.length, 'Run db:seed first');
    server = createApp(pool).listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    const loginAs = async (role, password) => {
      const login = await fetch(`http://127.0.0.1:${server.address().port}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role, password }),
      });
      assert.equal(login.status, 200);
      return login.headers.get('set-cookie').split(';')[0];
    };
    let cookie = await loginAs('qa', process.env.QA_PASSWORD || 'QaDemo123!');
    const request = async (path, method = 'GET', body) => {
      const res = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: body ? JSON.stringify(body) : undefined,
      });
      return { status: res.status, data: await res.json() };
    };
    assert.equal((await request('/api/health')).status, 200);
    const created = await request('/issues', 'POST', {
      title: 'Smoke test issue',
      description: 'Temporary integration verification',
    });
    assert.equal(created.status, 201);
    issueId = created.data.id;
    assert.equal(
      (
        await request(`/issues/${issueId}/triage`, 'PATCH', {
          assignee_id: members[0].id,
          sprint_id: sprints[0].id,
        })
      ).status,
      403,
    );
    cookie = await loginAs('lead', process.env.LEAD_PASSWORD || 'LeadDemo123!');
    assert.equal(
      (await request('/issues', 'POST', { title: 'Forbidden', description: 'Forbidden' })).status,
      403,
    );
    const invalid = await request(`/issues/${issueId}/triage`, 'PATCH', {
      assignee_id: 4294967295,
      sprint_id: sprints[0].id,
    });
    assert.equal(invalid.status, 400);
    const [unchanged] = await pool.execute('SELECT status, assignee_id FROM issues WHERE id = ?', [
      issueId,
    ]);
    assert.equal(unchanged[0].status, 'open');
    assert.equal(unchanged[0].assignee_id, null);
    const assigned = await request(`/issues/${issueId}/triage`, 'PATCH', {
      assignee_id: members[0].id,
      sprint_id: sprints[0].id,
    });
    assert.equal(assigned.status, 200);
    assert.equal(assigned.data.status, 'triaged');
    assert.equal(assigned.data.assignee_name, 'Demo Developer');
    const listed = await request(`/sprints/${sprints[0].id}/issues`);
    assert.ok(listed.data.some((issue) => issue.id === issueId));
    console.log(
      'MySQL integration passed: health, create, invalid assignment rollback, triage, sprint retrieval.',
    );
  } finally {
    if (issueId) await pool.execute('DELETE FROM issues WHERE id = ?', [issueId]);
    if (server) await new Promise((resolve) => server.close(resolve));
    await pool.end();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
