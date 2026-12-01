import { Link } from 'react-router';
import { useApiResource } from '../hooks/useApiResource.js';
import WorkspaceLayout from '../components/WorkspaceLayout.jsx';

export default function ApplicantDashboardPage({ user }) {
  const { data: applications, loading, error, refresh } = useApiResource('/applications/mine');
  return (
    <WorkspaceLayout title="Job seeker workspace" user={user}>
      <div className="page-heading">
        <h1>My dashboard</h1>
        <p>View your applications and follow their progress.</p>
      </div>
      <section className="panel" aria-labelledby="applications-heading">
        <h2 id="applications-heading">My applications</h2>
        {loading ? (
          <p role="status">Loading your applications…</p>
        ) : error ? (
          <div role="alert"><p>{error.message}</p><button type="button" onClick={refresh}>Try Again</button></div>
        ) : applications.length === 0 ? (
          <p>You have not submitted any applications yet. <Link to="/">Find jobs</Link> to get started.</p>
        ) : (
          <ul className="account-list">
            {applications.map((application) => {
              const date = application.applied_at ? new Date(application.applied_at) : null;

              return (
                <li key={application.id}>
                  <h3>{application.job_removed
                    ? application.job_title
                    : <Link to={`/jobs/${application.job_id}`}>{application.job_title}</Link>}</h3>
                  {application.job_removed && <p className="field-note">Posting removed</p>}
                  <p>{application.employer || 'Employer not provided'}</p>
                  {date && !Number.isNaN(date.getTime()) && (
                    <p className="field-note">Applied on <time dateTime={application.applied_at}>{date.toLocaleDateString()}</time></p>
                  )}
                  <p>Status: <span className="job-tag">{application.status || 'Not provided'}</span></p>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </WorkspaceLayout>
  );
}
