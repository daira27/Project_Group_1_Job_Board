const jwt = require('jsonwebtoken');

async function authenticate(req, res, next) {
  const match = /^Bearer ([^\s]+)$/i.exec(req.get('authorization') || '');
  if (!match) return res.status(401).json({ error: 'Valid bearer token required' });

  const secret = process.env.JWT_SECRET;
  if (!secret) return next(new Error('JWT_SECRET is required'));
  let id;
  try {
    id = Number(jwt.verify(match[1], secret, { algorithms: ['HS256'] }).sub);
    if (!Number.isSafeInteger(id) || id < 1) throw new Error('Invalid token subject');
  } catch {
    return res.status(401).json({ error: 'Valid bearer token required' });
  }

  try {
    const { rows: [user] } = await req.app.locals.db.query(
      'SELECT id, name, email, role, company_name FROM users WHERE id = $1 AND password_hash IS NOT NULL',
      [id],
    );
    if (!user) return res.status(401).json({ error: 'Valid bearer token required' });
    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

function requireRole(role) {
  return (req, res, next) => {
    if (req.user.role !== role) return res.status(403).json({ error: 'Forbidden' });
    next();
  };
}

module.exports = { authenticate, requireRole };
