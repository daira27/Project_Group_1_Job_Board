const express = require('express');

const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

function selectJobs(includeStatus = false) {
  return `
  SELECT
    jobs.id,
    jobs.title,
    jobs.description,
    jobs.requirements,
    jobs.location,
    jobs.job_type,
    jobs.min_salary,
    jobs.max_salary,
    jobs.created_at,
    jobs.updated_at,
    ${includeStatus ? 'jobs.status,' : ''}
    users.id AS employer_id,
    users.name AS employer_name,
    users.company_name AS employer
  FROM jobs
  JOIN users ON users.id = jobs.employer_id AND jobs.removed_at IS NULL
`;
}

const jobSelect = selectJobs();

router.get('/search', async (req, res, next) => {
  const { title, location, job_type: jobType, salary, employer } = req.query;
  const conditions = ["jobs.status = 'open'"];
  const values = [];
  const addCondition = (sql, value) => {
    values.push(value);
    conditions.push(sql.replace('?', `$${values.length}`));
  };

  if (typeof title === 'string' && title.trim()) {
    addCondition('jobs.title ILIKE ?', `%${title.trim()}%`);
  }
  if (typeof location === 'string' && location.trim()) {
    addCondition('jobs.location ILIKE ?', `%${location.trim()}%`);
  }
  if (typeof jobType === 'string' && jobType.trim()) {
    addCondition('jobs.job_type ILIKE ?', jobType.trim());
  }
  if (typeof salary === 'string' && salary.trim()) {
    const salaryAmount = Number(salary);
    if (!Number.isFinite(salaryAmount) || salaryAmount < 0) {
      return res.status(400).json({ error: 'salary must be a non-negative number' });
    }
    addCondition('(jobs.max_salary IS NULL OR jobs.max_salary >= ?)', salaryAmount);
  }
  if (typeof employer === 'string' && employer.trim()) {
    addCondition('users.company_name ILIKE ?', `%${employer.trim()}%`);
  }

  try {
    const result = await req.app.locals.db.query(
      `${jobSelect}
       WHERE ${conditions.join(' AND ')}
       ORDER BY jobs.created_at DESC`,
      values,
    );
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const result = await req.app.locals.db.query(
      `${jobSelect}
       ORDER BY jobs.created_at DESC`,
    );
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

const employerOnly = [authenticate, requireRole('employer')];
const jobFields = ['title', 'description', 'location', 'job_type', 'min_salary', 'max_salary', 'status', 'requirements'];
const jobTypes = ['Full-time', 'Part-time', 'Contract', 'Internship', 'Temporary'];

function jobInput(body, current = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      !Object.keys(body).length || Object.keys(body).some((key) => !jobFields.includes(key))) return null;
  const job = { status: 'open', requirements: null, min_salary: null, max_salary: null, ...current, ...body };

  for (const [key, limit] of Object.entries({ title: 160, description: 10000, location: 160 })) {
    if (typeof job[key] !== 'string' || !job[key].trim() || job[key].trim().length > limit) return null;
    job[key] = job[key].trim();
  }
  if (!jobTypes.includes(job.job_type) || !['open', 'closed', 'filled'].includes(job.status) ||
      (job.requirements !== null && (typeof job.requirements !== 'string' || job.requirements.length > 10000))) return null;

  for (const key of ['min_salary', 'max_salary']) {
    const value = job[key];
    if (value === null || value === '') {
      job[key] = null;
      continue;
    }
    if (!['number', 'string'].includes(typeof value) ||
        !/^\d{1,10}(?:\.\d{1,2})?$/.test(String(value))) return null;
    job[key] = Number(value);
  }
  if (job.min_salary !== null && job.max_salary !== null && job.max_salary < job.min_salary) return null;
  return jobFields.map((key) => job[key]);
}

function jobId(req, res, next) {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) {
    return res.status(400).json({ error: 'id must be a positive integer' });
  }
  req.jobId = id;
  next();
}

router.get('/mine', employerOnly, async (req, res, next) => {
  try {
    const { rows } = await req.app.locals.db.query(
      `${selectJobs(true)} WHERE jobs.employer_id = $1 ORDER BY jobs.created_at DESC`, [req.user.id],
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.post('/', employerOnly, async (req, res, next) => {
  const values = jobInput(req.body);
  if (!values) return res.status(400).json({ error: 'Invalid job fields' });
  try {
    const { rows: [job] } = await req.app.locals.db.query(
      `INSERT INTO jobs (employer_id, title, description, location, job_type, min_salary, max_salary, status, requirements)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, employer_id, title, description, location, job_type, min_salary, max_salary,
                 status, requirements, created_at, updated_at`, [req.user.id, ...values],
    );
    res.status(201).json(job);
  } catch (error) {
    next(error);
  }
});

router.patch('/:id', employerOnly, jobId, async (req, res, next) => {
  let client;
  try {
    client = await req.app.locals.db.connect();
    await client.query('BEGIN');
    const owner = [req.jobId, req.user.id];
    const { rows: [current] } = await client.query(
      'SELECT * FROM jobs WHERE id = $1 AND employer_id = $2 AND removed_at IS NULL FOR UPDATE', owner,
    );
    const values = current && jobInput(req.body, current);
    if (!values) {
      await client.query('ROLLBACK');
      return current ? res.status(400).json({ error: 'Invalid job fields' })
        : res.status(404).json({ error: 'Job not found' });
    }
    const { rows: [job] } = await client.query(
      `UPDATE jobs SET title = $3, description = $4, location = $5, job_type = $6,
       min_salary = $7, max_salary = $8, status = $9, requirements = $10, updated_at = NOW()
       WHERE id = $1 AND employer_id = $2
       RETURNING id, employer_id, title, description, location, job_type, min_salary, max_salary,
                 status, requirements, created_at, updated_at`, [...owner, ...values],
    );
    await client.query('COMMIT');
    res.json(job);
  } catch (error) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally {
    client?.release();
  }
});

router.delete('/:id', employerOnly, jobId, async (req, res, next) => {
  try {
    const { rowCount } = await req.app.locals.db.query(
      `UPDATE jobs SET removed_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND employer_id = $2 AND removed_at IS NULL`, [req.jobId, req.user.id],
    );
    if (!rowCount) return res.status(404).json({ error: 'Job not found' });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) {
    return res.status(400).json({ error: 'id must be a positive integer' });
  }

  try {
    const result = await req.app.locals.db.query(
      `${selectJobs(true)} WHERE jobs.id = $1`,
      [id],
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Job not found' });
    }
    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
