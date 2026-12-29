const $ = (selector) => document.querySelector(selector);
const escapeHtml = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );
let user = null;
const storageKey = 'triage-demo-v1';
function seed() {
  const titles = [
    'Checkout freezes after applying a discount',
    'Push notifications arrive twice on iOS',
    'Profile photo disappears after refresh',
    'Search results ignore selected filters',
    'Dark mode flashes on first launch',
    'Invite link opens an empty workspace',
    'Keyboard covers the comment field',
    'Activity feed shows incorrect timestamps',
  ];
  return {
    members: [
      { id: 1, name: 'Alex Kim' },
      { id: 2, name: 'Jamie Lee' },
      { id: 3, name: 'Morgan Reed' },
    ],
    sprints: [
      { id: 1, name: 'Sprint 24 · Polish & performance' },
      { id: 2, name: 'Sprint 25 · A better first impression' },
    ],
    issues: titles.map((title, index) => ({
      id: 101 + index,
      title,
      description: [
        'The issue occurs consistently in the latest mobile build. Open the checkout, apply a discount code, and tap Continue. The loading state never completes.',
        'Observed during QA on the latest release. Please investigate the reproduction steps and confirm the expected behavior.',
      ][index ? 1 : 0],
      priority: ['critical', 'high', 'high', 'medium', 'low', 'medium', 'high', 'low'][index],
      status: index < 6 ? 'open' : 'triaged',
      assignee_id: index < 6 ? null : index - 5,
      assignee_name: index < 6 ? null : ['Alex Kim', 'Jamie Lee'][index - 6],
      sprint_id: index < 6 ? null : 1,
      created_at: new Date(Date.now() - (index + 1) * 3600000).toISOString(),
    })),
  };
}
let demo;
try {
  demo = JSON.parse(localStorage.getItem(storageKey));
  if (
    !Array.isArray(demo?.issues) ||
    !Array.isArray(demo?.members) ||
    !Array.isArray(demo?.sprints)
  )
    demo = seed();
} catch {
  demo = seed();
}
let mode = 'demo',
  view = 'queue',
  issues = [],
  members = [],
  sprints = [],
  selectedSprint = 1,
  selectedIssue,
  search = '',
  priority = '',
  generation = 0;
const content = $('#content');
function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(demo));
  } catch {
    toast('Browser storage is unavailable. Changes last until this page closes.');
  }
}
let toastTimer;
function toast(message) {
  $('#toast').textContent = message;
  $('#toast').classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('visible'), 4000);
}
async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(10000),
  });
  let data;
  try {
    data = await response.json();
  } catch {
    throw Error('The live API is unavailable. Start the backend with MySQL, or select Demo data.');
  }
  if (response.status === 401) showLogin();
  if (!response.ok)
    throw Error(data.error || 'The database is unavailable. Check your MySQL connection.');
  return data;
}
async function allIssues(status) {
  const rows = [];
  for (let offset = 0; ; offset += 100) {
    const page = await api(`/issues?status=${status}&limit=100&offset=${offset}`);
    rows.push(...page);
    if (page.length < 100) return rows;
  }
}
async function load() {
  if (!user) return;
  const current = ++generation;
  $('#error').hidden = true;
  content.innerHTML = '<div class="empty">Loading your workspace…</div>';
  try {
    let next;
    if (mode === 'demo') next = [demo.issues, demo.members, demo.sprints];
    else {
      const [open, triaged, people, iterations] = await Promise.all([
        allIssues('open'),
        allIssues('triaged'),
        api('/team-members'),
        api('/sprints'),
      ]);
      next = [[...open, ...triaged], people, iterations];
    }
    if (current !== generation) return;
    [issues, members, sprints] = next;
    if (user.role === 'developer' && mode === 'demo')
      issues = issues.filter((i) => i.assignee_id === user.developer_id);
    if (!sprints.some((sprint) => sprint.id === selectedSprint)) selectedSprint = sprints[0]?.id;
    $('#connection').textContent = mode === 'demo' ? 'Demo workspace' : 'API connected';
    render();
  } catch (error) {
    if (current !== generation) return;
    issues = [];
    members = [];
    sprints = [];
    $('#connection').textContent = 'API unavailable';
    $('#error').textContent = error.message;
    $('#error').hidden = false;
    content.innerHTML =
      '<div class="panel empty"><h3>Let’s reconnect your workspace.</h3><p>Live data needs the Express API and a working MySQL connection.<br>You can still explore the complete workflow with Demo data.</p><button class="primary" id="retry">Try again</button></div>';
    $('#retry').onclick = load;
  }
}
const badge = (issue) =>
  `<span class="badge ${escapeHtml(issue.priority)}">${escapeHtml(issue.priority[0].toUpperCase() + issue.priority.slice(1))}</span>`;
const initials = (name) =>
  name
    .split(' ')
    .map((word) => word[0])
    .slice(0, 2)
    .join('');
function render() {
  if (user.role === 'developer') view = 'board';
  if (view === 'report' && user.role !== 'qa') view = 'queue';
  const titles = {
    queue: [
      'Triage queue',
      'Good work starts with triage.',
      'Turn incoming bugs into a clear plan for your team.',
    ],
    board: [
      'Sprint board',
      'A clear plan. A focused team.',
      'See what’s assigned and keep the next sprint moving.',
    ],
    report: [
      'Report a bug',
      'Spot it. Report it. Improve it.',
      'Give your team the context they need to make things better.',
    ],
  };
  $('#crumb').textContent = titles[view][0];
  $('#page-title').textContent = titles[view][1];
  $('#page-subtitle').textContent = titles[view][2];
  $('#reset').hidden = user.role !== 'lead';
  $('#report-button').hidden = view === 'report' || user.role !== 'qa';
  document.querySelector('[data-view=report]').hidden = user.role !== 'qa';
  document.querySelector('[data-view=queue]').hidden = user.role === 'developer';
  document
    .querySelectorAll('[data-view]')
    .forEach((button) => button.classList.toggle('active', button.dataset.view === view));
  $('#nav-count').textContent = issues.filter((issue) => issue.status === 'open').length;
  if (view === 'queue') renderQueue();
  else if (view === 'board') renderBoard();
  else renderReport();
}
function renderQueue() {
  const open = issues.filter((issue) => issue.status === 'open');
  content.innerHTML = `<section class="stats" aria-label="Workspace summary">${[
    ['Awaiting triage', open.length, 'Ready for a little direction', '☷'],
    [
      'High priority',
      open.filter((i) => ['high', 'critical'].includes(i.priority)).length,
      'High & critical issues',
      '⚑',
    ],
    [
      'Assigned to sprints',
      issues.filter((i) => i.status === 'triaged').length,
      'A plan is already in motion',
      '▦',
    ],
    ['Team members', members.length, 'Developers ready to help', '♧'],
  ]
    .map(
      ([label, value, note, icon]) =>
        `<div class="stat"><div class="stat-top">${label}<span>${icon}</span></div><div class="stat-value">${value.toString().padStart(2, '0')}</div><small>${note}</small></div>`,
    )
    .join(
      '',
    )}</section><section class="panel"><div class="panel-heading"><div><h2>Incoming issues <span class="count">${open.length}</span></h2><p>A little attention here goes a long way.</p></div><div class="filters"><label class="sr-only" for="search">Search issues</label><input id="search" placeholder="⌕  Search issues…" value="${escapeHtml(search)}"><label class="sr-only" for="priority-filter">Filter priority</label><select id="priority-filter"><option value="">All priorities</option>${['critical', 'high', 'medium', 'low'].map((p) => `<option value="${p}" ${p === priority ? 'selected' : ''}>${p[0].toUpperCase() + p.slice(1)}</option>`).join('')}</select></div></div><div class="table-wrap"><table><thead><tr><th>ISSUE</th><th>PRIORITY</th><th>REPORTED</th><th>ASSIGNEE</th><th></th></tr></thead><tbody id="issue-rows"></tbody></table></div><div class="panel-bottom"><span id="result-count"></span><span>Oldest first · ready when you are</span></div></section><div class="insight"><span class="spark">✧</span><div><h3>Small steps, smoother sprints.</h3><p>Assign a developer and a sprint to give every issue a clear next step.</p></div></div>`;
  function rows() {
    const filtered = open
      .filter(
        (i) =>
          (!priority || i.priority === priority) &&
          `${i.title} TQ-${i.id}`.toLowerCase().includes(search.toLowerCase()),
      )
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    $('#issue-rows').innerHTML = filtered.length
      ? filtered
          .map(
            (i) =>
              `<tr><td><button class="issue-title" data-issue="${i.id}">${escapeHtml(i.title)}</button><span class="issue-id">TQ-${i.id}</span></td><td>${badge(i)}</td><td>${escapeHtml(new Date(i.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }))}</td><td>— Unassigned</td><td><button class="triage-button" data-issue="${i.id}">${user.role === 'lead' ? 'Triage ↗' : 'View ↗'}</button></td></tr>`,
          )
          .join('')
      : '<tr><td colspan="5"><div class="empty"><h3>No issues here.</h3>Try another filter or report a new bug.</div></td></tr>';
    $('#result-count').textContent = `Showing ${filtered.length} of ${open.length} issues`;
  }
  $('#search').oninput = (event) => {
    search = event.target.value;
    rows();
  };
  $('#priority-filter').onchange = (event) => {
    priority = event.target.value;
    rows();
  };
  rows();
}
function renderBoard() {
  const assigned = issues.filter((i) => i.sprint_id === selectedSprint);
  content.innerHTML = `<div class="board-toolbar"><label>Sprint<select id="sprint-select">${sprints.length ? sprints.map((s) => `<option value="${s.id}" ${s.id === selectedSprint ? 'selected' : ''}>${escapeHtml(s.name)}</option>`).join('') : '<option>No sprints available</option>'}</select></label><p>${assigned.length} assigned issues</p></div><div class="board">${[
    ['Needs attention', ['critical', 'high']],
    ['Planned work', ['medium']],
    ['Small improvements', ['low']],
  ]
    .map(([name, priorities]) => {
      const list = assigned.filter((i) => priorities.includes(i.priority));
      return `<section class="board-column"><div class="column-title">${name}<span>${list.length}</span></div>${list.length ? list.map((i) => `<button class="card" data-issue="${i.id}"><span class="issue-id">TQ-${i.id}</span><h3>${escapeHtml(i.title)}</h3><p>${escapeHtml(i.description.slice(0, 100))}${i.description.length > 100 ? '…' : ''}</p><div class="card-bottom">${badge(i)}<span title="${escapeHtml(i.assignee_name)}" class="avatar">${escapeHtml(initials(i.assignee_name || '?'))}</span></div></button>`).join('') : `<div class="empty">Room for the next good fix.<br>${user.role === 'lead' ? 'Assign issues from the triage queue.' : 'Issues appear here once assigned by a Lead.'}</div>`}</section>`;
    })
    .join(
      '',
    )}</div><div class="insight"><span class="spark">▦</span><div><h3>One sprint, shared focus.</h3><p>Issues are grouped by priority. ${user.role === 'lead' ? 'Select a card to review or reassign it.' : 'Select a card to review its details.'}</p></div></div>`;
  $('#sprint-select').onchange = (event) => {
    selectedSprint = Number(event.target.value);
    renderBoard();
  };
}
function renderReport() {
  if (user.role !== 'qa') {
    view = user.role === 'developer' ? 'board' : 'queue';
    render();
    return;
  }
  content.innerHTML = `<form id="report-form" class="panel form-panel"><h2>Tell us what happened.</h2><p>A clear report is the first step toward a great fix.</p><label>Issue title<input name="title" required maxlength="200" placeholder="e.g. Checkout freezes after applying a discount"></label><label>Description<textarea name="description" required maxlength="15000" placeholder="What were you trying to do? What happened instead? Include steps to reproduce the issue."></textarea></label><label>Priority<select name="priority"><option value="low">Low — A minor inconvenience</option><option value="medium" selected>Medium — Needs attention</option><option value="high">High — Blocks an important workflow</option><option value="critical">Critical — Needs immediate action</option></select></label><div class="form-footer"><span>Your report will appear in the triage queue.</span><button class="primary" type="submit">Submit bug report →</button></div><p id="report-error" role="alert"></p></form>`;
  $('#report-form').onsubmit = async (event) => {
    event.preventDefault();
    if (user?.role !== 'qa') return;
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    data.title = data.title.trim();
    data.description = data.description.trim();
    if (!data.title || !data.description) {
      $('#report-error').textContent = 'Please add a title and description.';
      return;
    }
    const button = form.querySelector('button[type=submit]');
    button.disabled = true;
    try {
      if (mode === 'demo') {
        demo.issues.push({
          ...data,
          id: Math.max(100, ...demo.issues.map((i) => i.id)) + 1,
          status: 'open',
          assignee_id: null,
          assignee_name: null,
          sprint_id: null,
          created_at: new Date().toISOString(),
        });
        save();
      } else await api('/issues', { method: 'POST', body: JSON.stringify(data) });
      view = 'queue';
      search = '';
      priority = '';
      await load();
      toast('Bug reported. Your team can triage it now.');
    } catch (error) {
      $('#report-error').textContent = error.message;
    } finally {
      button.disabled = false;
    }
  };
}
function openIssue(issueId) {
  selectedIssue = issues.find((i) => i.id === issueId);
  if (!selectedIssue) return;
  $('#issue-detail').innerHTML =
    `<p class="issue-id">TQ-${selectedIssue.id} &nbsp; / &nbsp; ${escapeHtml(selectedIssue.status)}</p><h2>${escapeHtml(selectedIssue.title)}</h2>${badge(selectedIssue)}<p class="description">${escapeHtml(selectedIssue.description)}</p>`;
  const form = $('#triage-form');
  form.elements.assignee_id.innerHTML =
    '<option value="">Choose developer</option>' +
    members.map((m) => `<option value="${m.id}">${escapeHtml(m.name)}</option>`).join('');
  form.elements.sprint_id.innerHTML =
    '<option value="">Choose sprint</option>' +
    sprints.map((s) => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('');
  form.elements.assignee_id.value = selectedIssue.assignee_id || '';
  form.elements.sprint_id.value = selectedIssue.sprint_id || '';
  $('#dialog-error').textContent =
    !members.length || !sprints.length
      ? 'Add developers and sprints to your database before assigning issues.'
      : '';
  form.querySelector('.form-grid').hidden = user.role !== 'lead';
  form.querySelector('button[type=submit]').hidden = user.role !== 'lead';
  if (user.role !== 'lead')
    $('#dialog-error').textContent = 'Only a Lead can assign or reassign issues.';
  $('#issue-dialog').showModal();
}
$('#triage-form').onsubmit = async (event) => {
  event.preventDefault();
  if (user?.role !== 'lead') return;
  const form = event.currentTarget;
  const button = form.querySelector('button[type=submit]');
  button.disabled = true;
  const data = {
    assignee_id: Number(form.elements.assignee_id.value),
    sprint_id: Number(form.elements.sprint_id.value),
  };
  try {
    if (mode === 'demo') {
      Object.assign(selectedIssue, data, {
        status: 'triaged',
        assignee_name: members.find((m) => m.id === data.assignee_id).name,
      });
      save();
    } else
      await api(`/issues/${selectedIssue.id}/triage`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      });
    $('#issue-dialog').close();
    await load();
    toast('Issue assigned. A clear next step, sorted.');
  } catch (error) {
    $('#dialog-error').textContent = error.message;
  } finally {
    button.disabled = false;
  }
};
content.onclick = (event) => {
  const button = event.target.closest('[data-issue]');
  if (button) openIssue(Number(button.dataset.issue));
};
document.querySelectorAll('[data-view]').forEach(
  (button) =>
    (button.onclick = () => {
      view = button.dataset.view;
      render();
    }),
);
$('#report-button').onclick = () => {
  view = 'report';
  render();
};
$('#close-dialog').onclick = () => $('#issue-dialog').close();
$('#mode').onchange = (event) => {
  mode = event.target.value;
  $('#demo-banner').hidden = mode !== 'demo';
  load();
};
$('#reset').onclick = () => {
  if (user?.role !== 'lead') return;
  if (!confirm('Reset all demo changes and restore the sample issues?')) return;
  demo = seed();
  save();
  search = '';
  priority = '';
  load();
  toast('Demo workspace reset.');
};
function showLogin() {
  generation++;
  user = null;
  issues = [];
  members = [];
  sprints = [];
  $('#issue-dialog').close();
  document.body.classList.add('signed-out');
  $('#login-form').elements.password.value = '';
}
function signedIn(account) {
  user = account;
  view = user.role === 'developer' ? 'board' : user.role === 'qa' ? 'report' : 'queue';
  $('#user-profile').innerHTML =
    `<span class="avatar">${escapeHtml(initials(user.name))}</span><div>${escapeHtml(user.name)}<small>${escapeHtml(user.role === 'qa' ? 'QA' : user.role[0].toUpperCase() + user.role.slice(1))}</small></div>`;
  document.body.classList.remove('signed-out');
  load();
}
$('#login-form').onsubmit = async (event) => {
  event.preventDefault();
  const form = event.currentTarget,
    button = form.querySelector('button');
  button.disabled = true;
  $('#login-error').textContent = '';
  try {
    const result = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify(Object.fromEntries(new FormData(form))),
    });
    form.elements.password.value = '';
    signedIn(result.user);
  } catch (error) {
    $('#login-error').textContent = error.message;
  } finally {
    button.disabled = false;
  }
};
$('#logout').onclick = async () => {
  try {
    await api('/auth/logout', { method: 'POST' });
    showLogin();
  } catch (error) {
    toast(error.message);
  }
};
(async () => {
  try {
    const result = await api('/auth/me');
    signedIn(result.user);
  } catch {
    showLogin();
  }
})();
