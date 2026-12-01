const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

function tokenFor(id) {
  return jwt.sign({}, process.env.JWT_SECRET, {
    algorithm: 'HS256',
    subject: String(id),
    expiresIn: process.env.JWT_EXPIRES_IN || '1h',
  });
}

function credentials(body) {
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = body?.password;
  if (email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof password !== 'string' || !password || Buffer.byteLength(password) > 72) return null;
  return { email, password };
}

router.post('/register', async (req, res, next) => {
  const input = credentials(req.body);
  const { name, role, company_name: companyName } = req.body || {};
  if (!input || input.password.length < 8 || typeof name !== 'string' || !name.trim() ||
      name.trim().length > 120 || !['applicant', 'employer'].includes(role) ||
      (role === 'employer' && (typeof companyName !== 'string' || !companyName.trim() ||
        companyName.trim().length > 160))) {
    return res.status(400).json({ error: 'Invalid registration fields' });
  }

  try {
    // Validate signing configuration before creating an account.
    tokenFor(0);
    const hash = await bcrypt.hash(input.password, 12);
    const { rows: [user] } = await req.app.locals.db.query(
      `INSERT INTO users (name, email, password_hash, role, company_name)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, name, email, role, company_name`,
      [name.trim(), input.email, hash, role, role === 'employer' ? companyName.trim() : null],
    );
    res.status(201).json({ user, token: tokenFor(user.id) });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'Email already registered' });
    next(error);
  }
});

router.post('/login', async (req, res, next) => {
  const input = credentials(req.body);
  if (!input) return res.status(400).json({ error: 'Valid email and password required' });

  try {
    const { rows: [record] } = await req.app.locals.db.query(
      'SELECT id, name, email, role, company_name, password_hash FROM users WHERE lower(email) = $1',
      [input.email],
    );
    if (!record?.password_hash || !await bcrypt.compare(input.password, record.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    const { password_hash, ...user } = record;
    res.json({ user, token: tokenFor(user.id) });
  } catch (error) {
    next(error);
  }
});

router.get('/me', authenticate, (req, res) => res.json(req.user));

module.exports = router;
