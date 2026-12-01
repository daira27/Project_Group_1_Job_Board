import { useState } from 'react';
import { Link } from 'react-router';
import WorkspaceLayout from '../components/WorkspaceLayout.jsx';
import { useApiResource } from '../hooks/useApiResource.js';
import { useAuth } from '../services/auth.jsx';

const emptyJob = {
  title: '',
  location: '',
  job_type: 'Full-time',
  status: 'open',
  min_salary: '',
  max_salary: '',
  description: '',
  requirements: '',
};

export default function EmployerPage({ user }) {
  const { request } = useAuth();
  const { data: jobs = [], loading, error: loadError, refresh: refreshJobs } = useApiResource('/jobs/mine');
  const [selectedJob, setSelectedJob] = useState(null);
  const { data: applications = [], loading: loadingApplications, error: applicationsError, refresh: refreshApplications } =
    useApiResource(selectedJob ? `/jobs/${selectedJob.id}/applications` : null);
  const [jobForm, setJobForm] = useState({ ...emptyJob });
  const [editingId, setEditingId] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  function updateField(name, value) {
    setJobForm((current) => ({ ...current, [name]: value }));
  }

  function editJob(job) {
    setEditingId(job.id);
    setMessage('');
    setError('');
    setJobForm({
      title: job.title || '',
      location: job.location || '',
      job_type: job.job_type || 'Full-time',
      status: job.status,
      min_salary: job.min_salary ?? '',
      max_salary: job.max_salary ?? '',
      description: job.description || '',
      requirements: Array.isArray(job.requirements) ? job.requirements.join('\n') : job.requirements || '',
    });
  }

  function cancelEdit() {
    setEditingId(null);
    setJobForm({ ...emptyJob });
    setError('');
  }

  async function saveJob(event) {
    event.preventDefault();
    if (!jobForm.title.trim() || !jobForm.location.trim() || !jobForm.description.trim()) {
      setError('Enter a job title, location, and description.');
      return;
    }
    if (jobForm.min_salary !== '' && jobForm.max_salary !== '' && Number(jobForm.min_salary) > Number(jobForm.max_salary)) {
      setError('Maximum salary must be at least the minimum salary.');
      return;
    }
    const saved = await write(
      editingId ? `/jobs/${editingId}` : '/jobs',
      { method: editingId ? 'PATCH' : 'POST', body: jobForm },
      editingId ? 'Posting updated.' : 'Job posted.',
    );
    if (saved) {
      cancelEdit();
      refreshJobs();
      if (editingId === selectedJob?.id) {
        setSelectedJob({ ...selectedJob, title: jobForm.title });
        refreshApplications();
      }
    }
  }

  async function write(path, options, success) {
    setPending(true);
    setError('');
    setMessage('');
    try {
      await request(path, options);
      setMessage(success);
      return true;
    } catch (requestError) {
      setError(requestError.message);
      return false;
    } finally {
      setPending(false);
    }
  }

  async function removeJob(job) {
    if (!window.confirm(`Remove “${job.title}” from the job board?`)) return;
    if (await write(`/jobs/${job.id}`, { method: 'DELETE' }, 'Posting removed. Application history was kept.')) {
      if (editingId === job.id) cancelEdit();
      if (selectedJob?.id === job.id) setSelectedJob(null);
      refreshJobs();
    }
  }

  async function changeStatus(id, status) {
    if (await write(`/applications/${id}/status`, { method: 'PATCH', body: { status } }, 'Application status updated.')) {
      refreshApplications();
    }
  }

  return (
    <WorkspaceLayout title="Employer workspace" user={user}>
      <div className="page-heading">
        <h1>Employer dashboard</h1>
        <p>Manage your job postings and find your next teammate.</p>
      </div>
      {message && <p role="status">{message}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="two-column-layout">
        <section className="panel" aria-labelledby="my-jobs-heading">
          <h2 id="my-jobs-heading">My job postings</h2>
          {loading ? <p role="status">Loading your jobs…</p> : loadError ? (
            <div role="alert">
              <p>{loadError.message}</p>
              <button className="button-secondary" type="button" onClick={refreshJobs}>Try Again</button>
            </div>
          ) : jobs.length === 0 ? (
            <p>You have no job postings yet.</p>
          ) : (
            <ul className="employer-jobs">
              {jobs.map((job) => (
                <li key={job.id}>
                  <h3>{job.title}</h3>
                  <p className="job-meta">{job.location} &middot; {job.job_type} &middot; {job.status}</p>
                  <div className="form-actions">
                    <Link to={`/jobs/${job.id}`}>View job</Link>
                    <button className="button-secondary" type="button" disabled={pending} onClick={() => editJob(job)}>Edit</button>
                    <button className="button-secondary" type="button" disabled={pending} onClick={() => removeJob(job)}>Delete</button>
                    <button className="button-secondary" type="button" aria-pressed={selectedJob?.id === job.id} disabled={pending} onClick={() => {
                      setSelectedJob(job);
                      setError('');
                      setMessage('');
                      if (selectedJob?.id === job.id) refreshApplications();
                    }}>View Applications</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="job-detail-section">
            <h2>{selectedJob ? `Applications for ${selectedJob.title}` : 'Applications'}</h2>
            {!selectedJob ? (
              <p>Select a posting to review its applications.</p>
            ) : loadingApplications ? (
              <p role="status">Loading applications…</p>
            ) : applicationsError ? (
              <div role="alert"><p>{applicationsError.message}</p><button type="button" onClick={refreshApplications}>Try Again</button></div>
            ) : applications.length === 0 ? (
              <p>No applications for your jobs yet.</p>
            ) : (
              <ul className="account-list">
                {applications.map((application) => (
                  <li key={application.id}>
                    <h3>{application.applicant_name || `Applicant #${application.applicant_id}`}</h3>
                    <p><Link to={`/jobs/${application.job_id}`}>{application.job_title || `Job #${application.job_id}`}</Link></p>
                    {application.cover_letter && <p className="job-full-text">{application.cover_letter}</p>}
                    <label htmlFor={`application-status-${application.id}`}>Application status</label>
                    <select id={`application-status-${application.id}`} value={application.status} disabled={pending} onChange={(event) => changeStatus(application.id, event.target.value)}>
                      {['applied', 'offer', 'denied'].map((status) => <option key={status} value={status}>{status}</option>)}
                    </select>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
        <section className="panel" aria-labelledby="job-form-heading">
          <h2 id="job-form-heading">{editingId ? 'Edit job' : 'Post a job'}</h2>
          <form onSubmit={saveJob}>
            <fieldset disabled={pending}>
              <legend className="visually-hidden">Job posting details</legend>
              <label htmlFor="posting-title">Job title</label>
              <input id="posting-title" type="text" required maxLength="160" value={jobForm.title} onChange={(event) => updateField('title', event.target.value)} />
              <label htmlFor="posting-location">Location</label>
              <input id="posting-location" type="text" required maxLength="160" placeholder="City, state, or remote" value={jobForm.location} onChange={(event) => updateField('location', event.target.value)} />
              <label htmlFor="posting-type">Job type</label>
              <select id="posting-type" value={jobForm.job_type} onChange={(event) => updateField('job_type', event.target.value)}>
                {['Full-time', 'Part-time', 'Contract', 'Internship', 'Temporary'].map((type) => <option key={type} value={type}>{type}</option>)}
              </select>
              <label htmlFor="posting-status">Posting status</label>
              <select id="posting-status" value={jobForm.status} onChange={(event) => updateField('status', event.target.value)}>
                {['open', 'closed', 'filled'].map((status) => <option key={status} value={status}>{status}</option>)}
              </select>
              <div className="form-row">
                <div>
                  <label htmlFor="posting-min-salary">Minimum salary</label>
                  <input id="posting-min-salary" type="number" min="0" step="0.01" value={jobForm.min_salary} onChange={(event) => updateField('min_salary', event.target.value)} />
                </div>
                <div>
                  <label htmlFor="posting-max-salary">Maximum salary</label>
                  <input id="posting-max-salary" type="number" min="0" step="0.01" value={jobForm.max_salary} onChange={(event) => updateField('max_salary', event.target.value)} />
                </div>
              </div>
              <label htmlFor="posting-description">Description</label>
              <textarea id="posting-description" required maxLength={10000} rows="5" value={jobForm.description} onChange={(event) => updateField('description', event.target.value)} />
              <label htmlFor="posting-requirements">Requirements</label>
              <textarea id="posting-requirements" maxLength={10000} rows="4" value={jobForm.requirements} onChange={(event) => updateField('requirements', event.target.value)} />
              <div className="form-actions">
                <button type="submit">{editingId ? 'Save Changes' : 'Post Job'}</button>
                {editingId && <button className="button-secondary" type="button" onClick={cancelEdit}>Cancel Edit</button>}
              </div>
            </fieldset>
          </form>
        </section>
      </div>
    </WorkspaceLayout>
  );
}
