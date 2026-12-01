const express = require('express');
const { authenticate } = require('../middleware/auth');

const router = express.Router();
const fields = 'id, application_id, application_status, message, is_read, created_at';

router.get('/', authenticate, async (req, res, next) => {
  try {
    const { rows } = await req.app.locals.db.query(
      `SELECT n.id, n.application_id, n.application_status, n.message, n.is_read, n.created_at,
              j.title AS job_title
       FROM notifications n LEFT JOIN applications a ON a.id = n.application_id
       LEFT JOIN jobs j ON j.id = a.job_id
       WHERE n.user_id = $1 ORDER BY n.created_at DESC, n.id DESC`, [req.user.id],
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.patch('/:id/read', authenticate, async (req, res, next) => {
  const id = Number(req.params.id);
  if (!/^\d+$/.test(req.params.id) || id < 1 || id > 2147483647) {
    return res.status(400).json({ error: 'id must be a positive integer' });
  }
  try {
    const { rows: [notification] } = await req.app.locals.db.query(
      `UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2 RETURNING ${fields}`,
      [id, req.user.id],
    );
    if (!notification) return res.status(404).json({ error: 'Notification not found' });
    res.json(notification);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
