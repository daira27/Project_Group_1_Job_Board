import { useState } from 'react';
import WorkspaceLayout from '../components/WorkspaceLayout.jsx';
import { useAuth } from '../services/auth.jsx';

export default function NotificationsPage({ user, notifications }) {
  const { request } = useAuth();
  const { data, loading, error, refresh } = notifications;
  const [pendingId, setPendingId] = useState(null);
  const [writeError, setWriteError] = useState('');

  async function markRead(id) {
    setPendingId(id);
    setWriteError('');
    try {
      await request(`/notifications/${id}/read`, { method: 'PATCH' });
      refresh();
    } catch (requestError) {
      setWriteError(requestError.message);
    } finally {
      setPendingId(null);
    }
  }

  return (
    <WorkspaceLayout title={user.role === 'employer' ? 'Employer workspace' : 'Job seeker workspace'} user={user}>
      <div className="page-heading">
        <h1>Notifications</h1>
        <p>Updates about your job applications.</p>
      </div>
      <section className="panel" aria-labelledby="updates-heading">
        <h2 id="updates-heading">Application updates</h2>
        <button className="button-secondary" type="button" disabled={loading} onClick={refresh}>Refresh</button>
        {writeError && <p role="alert" className="form-error">{writeError}</p>}
        {loading ? <p role="status">Loading notifications…</p> : error ? (
          <p role="alert">{error.message}</p>
        ) : data.length === 0 ? (
          <p>No notifications yet.</p>
        ) : (
          <ul className="account-list">
            {data.map((notification) => (
              <li key={notification.id}>
                {notification.job_title && <h3>{notification.job_title}</h3>}
                <p>{notification.message}</p>
                <p className="field-note"><time dateTime={notification.created_at}>
                  {new Date(notification.created_at).toLocaleString()}
                </time></p>
                {notification.is_read ? <span className="job-tag">Read</span> : (
                  <button className="button-secondary" type="button" disabled={pendingId !== null} onClick={() => markRead(notification.id)}>
                    {pendingId === notification.id ? 'Marking as read…' : 'Mark as read'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </WorkspaceLayout>
  );
}
