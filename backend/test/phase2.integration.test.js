const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { once } = require('node:events');
const { Pool } = require('pg');
const createApp = require('../src/app');

const connectionString = process.env.TEST_DATABASE_URL;
const sqlFile = (path) => readFileSync(require.resolve(`../database/${path}`), 'utf8');
const migration = sqlFile('migrations/001_phase2.sql').replace(/^\\set.*\n/, '');
const jobInput = {
  title: 'Developer', description: 'Build web tools', location: 'Remote', job_type: 'Full-time',
  min_salary: '50000.00', max_salary: 75000, requirements: 'JavaScript\nPostgreSQL',
};

test('Phase 2 PostgreSQL integration', { skip: !connectionString && 'Set TEST_DATABASE_URL to run' }, async (t) => {
  const url = new URL(connectionString);
  assert.match(decodeURIComponent(url.pathname), /^\/[a-z0-9_]+_test$/i,
    'TEST_DATABASE_URL must name a dedicated database ending in _test');
  const schema = `phase2_${randomUUID().replaceAll('-', '')}`;
  const admin = new Pool({ connectionString });
  let db;
  let server;
  let schemaCreated = false;
  const oldSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'phase2-postgresql-test-secret';
  t.after(async () => {
    if (oldSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = oldSecret;
    if (server?.listening) {
      await new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections();
      });
    }
    try {
      if (db) await db.end();
      if (schemaCreated) await admin.query(`DROP SCHEMA ${schema} CASCADE`);
    } finally {
      await admin.end();
    }
  });
  await admin.query(`CREATE SCHEMA ${schema}`);
  schemaCreated = true;
  db = new Pool({ connectionString, options: `-c search_path=${schema}` });
  assert.equal((await db.query('SELECT current_schema() AS name')).rows[0].name, schema);
  await db.query(sqlFile('schema.sql'));
  await db.query(sqlFile('seed.sql'));
  const legacy = await db.query(`INSERT INTO users (name,email) SELECT 'Legacy ' || n, 'legacy' || n || '@example.com'
    FROM generate_series(1,4) AS n RETURNING id`);
  await db.query(`INSERT INTO applications (job_id, applicant_id, status)
    SELECT 1, id, status FROM unnest($1::int[], ARRAY['submitted','reviewing','accepted','rejected']) AS old(id,status)`,
  [legacy.rows.map(({ id }) => id)]);
  await db.query("INSERT INTO notifications (user_id, message) VALUES ($1, 'Legacy notification')", [legacy.rows[0].id]);

  await t.test('migration is repeatable and preserves Phase 1 rows and relationships', async () => {
    await db.query(migration);
    await db.query(migration);
    assert.deepEqual((await db.query('SELECT status FROM applications ORDER BY id')).rows.map((r) => r.status),
      ['applied', 'applied', 'offer', 'denied']);
    assert.equal((await db.query('SELECT count(*)::int AS n FROM jobs JOIN users ON jobs.employer_id = users.id')).rows[0].n, 6);
    assert.deepEqual((await db.query('SELECT message, application_id FROM notifications')).rows,
      [{ message: 'Legacy notification', application_id: null }]);
    await assert.rejects(db.query("UPDATE applications SET status = 'accepted' WHERE id = 1"), { code: '23514' });
    await assert.rejects(db.query("INSERT INTO users (name,email) VALUES ('Duplicate','Maya.Chen@northstar.example')"),
      { code: '23505' });
    await assert.rejects(db.query("INSERT INTO notifications (user_id, message, application_id) VALUES ($1, 'bad', -1)",
      [legacy.rows[0].id]), { code: '23503' });
  });

  server = createApp(db).listen(0, '127.0.0.1');
  await once(server, 'listening');
  async function request(method, path, { token, body } = {}, expected = 200) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    });
    const result = response.status === 204 ? undefined : await response.json();
    if (expected !== null) assert.equal(response.status, expected, `${method} ${path}: ${JSON.stringify(result)}`);
    return expected === null ? { status: response.status, body: result } : result;
  }
  const password = 'Integration!2026';
  const register = (name, role) => request('POST', '/auth/register', {
    body: { name, role, email: `${name}@example.com`, password, company_name: 'Test Company' },
  }, 201);

  const employer = await register('Owner', 'employer');
  const outsider = await register('Other', 'employer');
  const applicant = await register('Applicant', 'applicant');
  const otherApplicant = await register('OtherApplicant', 'applicant');
  const owner = { token: employer.token };
  const other = { token: outsider.token };
  const candidate = { token: applicant.token };
  const another = { token: otherApplicant.token };
  let job;
  let application;
  let notification;

  await t.test('login and account identity protect credentials and enforce unique emails', async () => {
    const { user, token } = await request('POST', '/auth/login', { body: { email: ' APPLICANT@example.com ', password } });
    assert.deepEqual(user, applicant.user);
    assert.deepEqual(await request('GET', '/auth/me', { token }), applicant.user);
    assert.ok(!('password_hash' in user));
    const stored = await db.query('SELECT password_hash FROM users WHERE id = $1', [user.id]);
    assert.match(stored.rows[0].password_hash, /^\$2[ab]\$12\$/);
    await request('POST', '/auth/login', { body: { email: user.email, password: 'bad-password' } }, 401);
    await request('POST', '/auth/login', { body: { email: 'maya.chen@northstar.example', password } }, 401);
    await request('POST', '/auth/register', { body: { email: 'aPPlicant@example.com', password, name: 'Duplicate', role: 'applicant' } }, 409);
  });

  await t.test('employer creates and edits jobs while write permissions and ownership are enforced', async () => {
    assert.equal((await request('GET', '/jobs')).length, 6);
    assert.equal((await request('GET', '/jobs/search')).length, 5);
    await request('POST', '/jobs', { ...candidate, body: jobInput }, 403);
    await request('POST', '/jobs', { ...owner, body: { ...jobInput, min_salary: 90000 } }, 400);
    job = await request('POST', '/jobs', { ...owner, body: jobInput }, 201);
    assert.equal(job.employer_id, employer.user.id);
    assert.equal(job.requirements, jobInput.requirements);
    assert.equal((await request('GET', `/jobs/${job.id}`)).requirements, jobInput.requirements);
    assert.equal((await request('GET', '/jobs/mine', owner))[0].status, 'open');
    assert.deepEqual(await request('GET', '/jobs/mine', other), []);
    await request('PATCH', `/jobs/${job.id}`, { ...other, body: { title: 'Forbidden' } }, 404);
    await request('DELETE', `/jobs/${job.id}`, other, 404);
    const changed = await request('PATCH', `/jobs/${job.id}`, { ...owner, body: { title: 'Updated', min_salary: '' } });
    assert.equal(changed.title, 'Updated');
    assert.equal(changed.min_salary, null);
    assert.equal(changed.max_salary, '75000.00');
  });

  await t.test('only applicants can submit and concurrent duplicate applications are rejected', async () => {
    const path = `/jobs/${job.id}/applications`;
    await request('POST', path, owner, 403);
    await request('POST', path, { ...candidate, body: { cover_letter: 2 } }, 400);
    const { rows: [closedJob] } = await db.query("SELECT id FROM jobs WHERE status = 'closed'");
    await request('POST', `/jobs/${closedJob.id}/applications`, candidate, 409);
    assert.deepEqual(await request('GET', path, owner), []);
    const results = await Promise.all([
      request('POST', path, { ...candidate, body: { cover_letter: 'Hello' } }, null),
      request('POST', path, { ...candidate, body: { cover_letter: 'Hello' } }, null),
    ]);
    assert.deepEqual(results.map((result) => result.status).sort(), [201, 409]);
    application = results.find((result) => result.status === 201).body;
    assert.equal(application.status, 'applied');
    assert.equal((await request('GET', '/applications/mine', candidate))[0].id, application.id);
    assert.deepEqual(await request('GET', '/applications/mine', another), []);
    assert.equal((await request('GET', path, owner))[0].applicant_name, 'Applicant');
    await request('GET', path, other, 404);
    await assert.rejects(db.query('INSERT INTO applications(job_id, applicant_id) VALUES ($1, $2)',
      [job.id, applicant.user.id]), { code: '23505' });
  });

  await t.test('status updates enforce ownership and notify only once per actual change', async () => {
    const path = `/applications/${application.id}/status`;
    const offer = { body: { status: 'offer' } };
    await request('PATCH', path, { ...candidate, ...offer }, 403);
    await request('PATCH', path, { ...other, ...offer }, 404);
    await request('PATCH', path, { ...owner, body: { status: 'accepted' } }, 400);
    await Promise.all([request('PATCH', path, { ...owner, ...offer }), request('PATCH', path, { ...owner, ...offer })]);
    const notifications = await request('GET', '/notifications', candidate);
    assert.equal(notifications.length, 1);
    [notification] = notifications;
    assert.equal(notification.application_id, application.id);
    assert.equal(notification.application_status, 'offer');
    assert.equal(notification.is_read, false);
    assert.equal(notification.job_title, 'Updated');
    assert.deepEqual(await request('GET', '/notifications', another), []);
    await request('PATCH', `/notifications/${notification.id}/read`, another, 404);
    assert.equal((await request('PATCH', `/notifications/${notification.id}/read`, candidate)).is_read, true);
    assert.equal((await request('GET', '/notifications', candidate))[0].is_read, true);
  });

  await t.test('notification insert failure rolls back the application status', async (subTest) => {
    await db.query("ALTER TABLE notifications ADD CONSTRAINT test_reject_denied CHECK (application_status <> 'denied')");
    try {
      const log = subTest.mock.method(console, 'error', () => {});
      const result = await request('PATCH', `/applications/${application.id}/status`,
        { ...owner, body: { status: 'denied' } }, 500);
      assert.deepEqual(result, { error: 'Internal server error' });
      assert.equal(log.mock.calls[0].arguments[0].code, '23514');
      assert.equal((await request('GET', '/applications/mine', candidate))[0].status, 'offer');
      assert.equal((await request('GET', '/notifications', candidate)).length, 1);
    } finally {
      await db.query('ALTER TABLE notifications DROP CONSTRAINT test_reject_denied');
    }
    const updated = await request('PATCH', `/applications/${application.id}/status`, { ...owner, body: { status: 'denied' } });
    assert.equal(updated.status, 'denied');
    assert.equal((await request('GET', '/notifications', candidate)).length, 2);
  });

  await t.test('profile updates are private and support partial edits and clearing the picture', async () => {
    const picture = 'https://images.example.com/profile.png';
    const profile = await request('PATCH', '/profile', { ...candidate, body: { bio: 'Software student', profile_picture_url: picture } });
    assert.equal(profile.profile_picture_url, picture);
    assert.equal((await request('GET', '/profile', candidate)).bio, 'Software student');
    assert.equal((await request('GET', '/profile', another)).bio, null);
    await request('PATCH', '/profile', { ...another, body: { id: applicant.user.id, bio: 'Forbidden' } }, 400);
    const cleared = await request('PATCH', '/profile', { ...candidate, body: { profile_picture_url: null } });
    assert.equal(cleared.profile_picture_url, null);
    assert.equal(cleared.bio, 'Software student');
  });

  await t.test('soft removal hides the posting and preserves application and notification history', async () => {
    await request('DELETE', `/jobs/${job.id}`, owner, 204);
    await request('DELETE', `/jobs/${job.id}`, owner, 404);
    await request('GET', `/jobs/${job.id}`, {}, 404);
    await request('POST', `/jobs/${job.id}/applications`, another, 404);
    assert.ok((await request('GET', '/jobs')).every((row) => row.id !== job.id));
    assert.ok((await request('GET', '/jobs/search')).every((row) => row.id !== job.id));
    assert.deepEqual(await request('GET', '/jobs/mine', owner), []);
    assert.equal((await request('GET', '/applications/mine', candidate))[0].job_removed, true);
    assert.equal((await request('GET', `/jobs/${job.id}/applications`, owner))[0].id, application.id);
    assert.equal((await request('GET', '/notifications', candidate)).length, 2);
  });
});
