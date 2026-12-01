require('dotenv').config();
const bcrypt = require('bcrypt');
const db = require('../src/config/db');

const accounts = [
  ['Demo Employer', 'employer@demo.example', 'DemoEmployer!2026', 'employer', 'Demo Company'],
  ['Demo Applicant', 'applicant@demo.example', 'DemoApplicant!2026', 'applicant', null],
];

async function seed() {
  if (!['development', 'test'].includes(process.env.NODE_ENV)) {
    throw new Error('Demo accounts require NODE_ENV=development or NODE_ENV=test');
  }
  const values = [];
  for (const [name, email, password, role, company] of accounts) {
    values.push(name, email, await bcrypt.hash(password, 12), role, company);
  }
  const { rowCount } = await db.query(
    `INSERT INTO users (name, email, password_hash, role, company_name)
     VALUES ($1, $2, $3, $4, $5), ($6, $7, $8, $9, $10)
     ON CONFLICT DO NOTHING`, values,
  );
  console.log(`Created ${rowCount} demo accounts. Existing accounts were kept.`);
}

seed().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => db.end());
