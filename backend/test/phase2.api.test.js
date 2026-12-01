const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const createApp = require('../src/app');

const secret = 'phase2-api-test-secret';
const applicant = { id: 1, name: 'Alice', email: 'alice@example.com', role: 'applicant', company_name: null };
const registration = { name: 'Alice', email: ' Alice@Example.com ', password: 'examplePassword!', role: 'applicant' };

async function openApi(t, query) {
  const previous = process.env.JWT_SECRET;
  process.env.JWT_SECRET = secret;
  const server = createApp({ query }).listen(0, '127.0.0.1');
  t.after(async () => {
    if (previous === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previous;
    await new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections();
    });
  });
  await once(server, 'listening');
  return async (path, method = 'GET', body, token) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  };
}

test('registration normalizes email, hashes the password and returns a signed token', async (t) => {
  const request = await openApi(t, async (sql, values) => {
    assert.match(sql, /INSERT INTO users/);
    assert.equal(values[1], applicant.email);
    assert.ok(await bcrypt.compare(registration.password, values[2]));
    return { rows: [applicant] };
  });
  const result = await request('/auth/register', 'POST', registration);
  assert.equal(result.status, 201);
  assert.deepEqual(result.body.user, applicant);
  assert.equal(jwt.verify(result.body.token, secret).sub, '1');
});

test('invalid registration fields, admin role and oversized passwords are rejected', async (t) => {
  const request = await openApi(t, () => assert.fail('unexpected query'));
  for (const fields of [{ role: 'admin' }, { role: 'employer' }, { email: 'invalid' }, { password: 'é'.repeat(37) }]) {
    assert.equal((await request('/auth/register', 'POST', { ...registration, ...fields })).status, 400);
  }
});

test('invalid and missing bearer tokens cannot access private routes', async (t) => {
  const request = await openApi(t, () => assert.fail('unexpected query'));
  for (const path of ['/auth/me', '/jobs/mine', '/applications/mine', '/profile', '/notifications']) {
    assert.equal((await request(path)).status, 401);
  }
  const expired = jwt.sign({}, secret, { subject: '1', expiresIn: -1 });
  assert.equal((await request('/auth/me', 'GET', undefined, expired)).status, 401);
  assert.equal((await request('/profile', 'GET', undefined, 'invalid')).status, 401);
});

test('JWT permissions use the database role and reject private field edits', async (t) => {
  const request = await openApi(t, () => ({ rows: [applicant] }));
  const token = jwt.sign({ role: 'employer' }, secret, { subject: '1' });
  assert.deepEqual((await request('/auth/me', 'GET', undefined, token)).body, applicant);
  assert.equal((await request('/jobs/mine', 'GET', undefined, token)).status, 403);
  assert.equal((await request('/profile', 'PATCH', { role: 'employer' }, token)).status, 400);
  assert.equal((await request('/profile', 'PATCH', { profile_picture_url: 'javascript:alert(1)' }, token)).status, 400);
});
