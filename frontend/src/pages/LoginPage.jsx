import { useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../services/auth.jsx';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { signIn } = useAuth();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function login(event) {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setError('');
    setPending(true);
    try {
      await signIn('login', { email, password });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="page-heading">
        <h1>Your next step starts here</h1>
        <p>Log in to manage your account.</p>
      </div>
      <section className="panel" aria-labelledby="login-heading">
        <h2 id="login-heading">Welcome back</h2>
        <form onSubmit={login}>
          <fieldset disabled={pending}>
            <legend className="visually-hidden">Login details</legend>
            <label htmlFor="login-email">Email address</label>
            <input id="login-email" type="email" autoComplete="email" placeholder="you@example.com" required value={email} onChange={(event) => setEmail(event.target.value)} />
            <label htmlFor="login-password">Password</label>
            <input id="login-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="full-width" type="submit">Login</button>
          </fieldset>
        </form>
        <p className="auth-switch">New to Online Job Portal? <Link to="/signup">Sign Up &rarr;</Link></p>
      </section>
    </div>
  );
}
