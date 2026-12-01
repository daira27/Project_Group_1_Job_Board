\set ON_ERROR_STOP on
BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS users_lower_email_idx ON users (lower(email));

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS bio TEXT,
  ADD COLUMN IF NOT EXISTS profile_picture_url TEXT;

ALTER TABLE jobs
  ADD COLUMN IF NOT EXISTS requirements TEXT,
  ADD COLUMN IF NOT EXISTS removed_at TIMESTAMPTZ;

ALTER TABLE applications DROP CONSTRAINT IF EXISTS applications_status_check;
UPDATE applications
SET status = CASE status
  WHEN 'submitted' THEN 'applied'
  WHEN 'reviewing' THEN 'applied'
  WHEN 'accepted' THEN 'offer'
  WHEN 'rejected' THEN 'denied'
END
WHERE status IN ('submitted', 'reviewing', 'accepted', 'rejected');
ALTER TABLE applications
  ALTER COLUMN status SET DEFAULT 'applied',
  ADD CONSTRAINT applications_status_check CHECK (status IN ('applied', 'offer', 'denied'));

ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS application_id INTEGER REFERENCES applications(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS application_status VARCHAR(20)
    CHECK (application_status IN ('applied', 'offer', 'denied'));

COMMIT;
