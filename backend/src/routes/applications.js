const express = require('express');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();
const applicantOnly = [authenticate, requireRole('applicant')];
const employerOnly = [authenticate, requireRole('employer')];
const statuses = ['applied', 'offer', 'denied'];

router.param('id', (req, res, next, value) => {
  const id = Number(value);
  if (!/^\d+$/.test(value) || id < 1 || id > 2147483647) {
    return res.status(400).json({ error: 'id must be a positive integer' });
  }
  req.resourceId = id;
  next();
});

router.post('/jobs/:id/applications', applicantOnly, async (req, res, next) => {
  const coverLetter = req.body?.cover_letter ?? null;
  if (coverLetter !== null && (typeof coverLetter !== 'string' || coverLetter.length > 10000)) {
    return res.status(400).json({ error: 'Invalid cover letter' });
  }

  let client;
  try {
    client = await req.app.locals.db.connect();
    await client.query('BEGIN');
    // Share the job lock with other applicants and serialize against job edits and removal.
    const { rows: [job] } = await client.query(
      'SELECT status FROM jobs WHERE id = $1 AND removed_at IS NULL FOR SHARE', [req.resourceId],
    );
    if (!job || job.status !== 'open') {
      await client.query('ROLLBACK');
      return job ? res.status(409).json({ error: 'Job is not open for applications' })
        : res.status(404).json({ error: 'Job not found' });
    }
    const { rows: [application] } = await client.query(
      `INSERT INTO applications (job_id, applicant_id, cover_letter)
       VALUES ($1, $2, $3)
       ON CONFLICT (job_id, applicant_id) DO NOTHING
       RETURNING id, job_id, applicant_id, cover_letter, status, applied_at`,
      [req.resourceId, req.user.id, coverLetter],
    );
    await client.query('COMMIT');
    if (!application) return res.status(409).json({ error: 'You already applied for this job' });
    res.status(201).json(application);
  } catch (error) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally {
    client?.release();
  }
});

router.get('/applications/mine', applicantOnly, async (req, res, next) => {
  try {
    const { rows } = await req.app.locals.db.query(
      `SELECT a.id, a.job_id, a.cover_letter, a.status, a.applied_at,
              j.title AS job_title, j.removed_at IS NOT NULL AS job_removed, u.company_name AS employer
       FROM applications a JOIN jobs j ON j.id = a.job_id JOIN users u ON u.id = j.employer_id
       WHERE a.applicant_id = $1 ORDER BY a.applied_at DESC, a.id DESC`, [req.user.id],
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.get('/jobs/:id/applications', employerOnly, async (req, res, next) => {
  try {
    const { rows } = await req.app.locals.db.query(
      `SELECT a.id, a.job_id, a.applicant_id, a.cover_letter, a.status, a.applied_at,
              u.name AS applicant_name, j.title AS job_title
       FROM jobs j LEFT JOIN applications a ON a.job_id = j.id
       LEFT JOIN users u ON u.id = a.applicant_id
       WHERE j.id = $1 AND j.employer_id = $2
       ORDER BY a.applied_at DESC, a.id DESC`, [req.resourceId, req.user.id],
    );
    if (!rows.length) return res.status(404).json({ error: 'Job not found' });
    res.json(rows[0].id === null ? [] : rows);
  } catch (error) {
    next(error);
  }
});

router.patch('/applications/:id/status', employerOnly, async (req, res, next) => {
  const status = req.body?.status;
  if (!statuses.includes(status)) return res.status(400).json({ error: 'Invalid application status' });

  let client;
  try {
    client = await req.app.locals.db.connect();
    await client.query('BEGIN');
    const { rows: [current] } = await client.query(
      `SELECT a.id, a.job_id, a.applicant_id, a.cover_letter, a.status, a.applied_at, j.title AS job_title
       FROM applications a JOIN jobs j ON j.id = a.job_id
       WHERE a.id = $1 AND j.employer_id = $2 FOR UPDATE OF a`, [req.resourceId, req.user.id],
    );
    if (!current) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Application not found' });
    }
    if (current.status !== status) {
      await client.query('UPDATE applications SET status = $1 WHERE id = $2', [status, current.id]);
      await client.query(
        `INSERT INTO notifications (user_id, application_id, application_status, message)
         VALUES ($1, $2, $3, $4)`,
        [current.applicant_id, current.id, status, `Your application for ${current.job_title} is now ${status}.`],
      );
    }
    await client.query('COMMIT');
    res.json({ ...current, status });
  } catch (error) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally {
    client?.release();
  }
});

module.exports = router;
