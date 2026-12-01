const express = require('express');
const { authenticate } = require('../middleware/auth');

const router = express.Router();
const profileFields = 'id, name, email, role, company_name, bio, profile_picture_url';

function validPicture(value) {
  if (value === null) return true;
  if (typeof value !== 'string' || value.length > 2048 || !/^https?:\/\//i.test(value) || /\s/.test(value)) {
    return false;
  }
  try {
    const url = new URL(value);
    return Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

router.get('/', authenticate, async (req, res, next) => {
  try {
    const { rows: [profile] } = await req.app.locals.db.query(
      `SELECT ${profileFields} FROM users WHERE id = $1`, [req.user.id],
    );
    if (!profile) return res.status(404).json({ error: 'Profile not found' });
    res.json(profile);
  } catch (error) {
    next(error);
  }
});

router.patch('/', authenticate, async (req, res, next) => {
  const body = req.body || {};
  const keys = Object.keys(body);
  const { bio, profile_picture_url: picture } = body;
  if (!keys.length || keys.some((key) => !['bio', 'profile_picture_url'].includes(key)) ||
      (keys.includes('bio') && bio !== null && (typeof bio !== 'string' || bio.length > 2000)) ||
      (keys.includes('profile_picture_url') && !validPicture(picture))) {
    return res.status(400).json({ error: 'Invalid profile fields' });
  }

  try {
    const { rows: [profile] } = await req.app.locals.db.query(
      `UPDATE users SET bio = CASE WHEN $2 THEN $3 ELSE bio END,
                        profile_picture_url = CASE WHEN $4 THEN $5 ELSE profile_picture_url END
       WHERE id = $1 RETURNING ${profileFields}`,
      [req.user.id, keys.includes('bio'), bio ?? null, keys.includes('profile_picture_url'), picture ?? null],
    );
    if (!profile) return res.status(404).json({ error: 'Profile not found' });
    res.json(profile);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
