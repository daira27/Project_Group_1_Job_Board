import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import { useAuth } from './services/auth.jsx';
import { useApiResource } from './hooks/useApiResource.js';
import AppLayout from './components/AppLayout.jsx';
import JobListingsPage from './pages/JobListingsPage.jsx';
import JobDetailsPage from './pages/JobDetailsPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import SignUpPage from './pages/SignUpPage.jsx';
import JobSeekerPage from './pages/JobSeekerPage.jsx';
import EmployerPage from './pages/EmployerPage.jsx';
import ApplicantDashboardPage from './pages/ApplicantDashboardPage.jsx';
import NotificationsPage from './pages/NotificationsPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';

export default function App() {
  const { user, logout, restoring, restoreError, retryRestore } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const dashboardPath = user?.role === 'employer' ? '/employer' : '/dashboard';
  const notifications = useApiResource(user ? '/notifications' : null, pathname);
  const unreadCount = notifications.data?.filter((item) => !item.is_read).length;

  function signOut() {
    logout();
    navigate('/login', { replace: true });
  }

  if (restoring) {
    return (
      <main className="container page-content">
        {restoreError ? (
          <div className="panel" role="alert">
            <p>{restoreError}</p>
            <div className="form-actions">
              <button type="button" onClick={retryRestore}>Retry session</button>
              <button type="button" className="button-secondary" onClick={signOut}>Sign out</button>
            </div>
          </div>
        ) : <p role="status">Restoring your session…</p>}
      </main>
    );
  }

  return (
    <Routes>
      <Route element={<AppLayout user={user} onLogout={signOut} unreadCount={unreadCount} />}>
        <Route index element={<JobListingsPage />} />
        <Route path="jobs/:jobId" element={<JobDetailsPage user={user} />} />
        <Route path="login" element={user ? <Navigate to={dashboardPath} replace /> : <LoginPage />} />
        <Route path="signup" element={user ? <Navigate to={dashboardPath} replace /> : <SignUpPage />} />
        <Route path="profile" element={user ? <JobSeekerPage user={user} /> : <Navigate to="/login" replace />} />
        <Route path="dashboard" element={
          !user ? <Navigate to="/login" replace />
            : user.role === 'applicant' ? <ApplicantDashboardPage user={user} />
              : <Navigate to="/profile" replace />
        } />
        <Route path="notifications" element={
          !user ? <Navigate to="/login" replace />
            : <NotificationsPage user={user} notifications={notifications} />
        } />
        <Route path="employer" element={
          !user ? <Navigate to="/login" replace />
            : user.role === 'employer' ? <EmployerPage user={user} />
              : <Navigate to="/profile" replace />
        } />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
