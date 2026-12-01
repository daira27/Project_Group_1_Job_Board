import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest } from './api.js';

const AuthContext = createContext(null);
const storageKey = 'job-board-token';

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => sessionStorage.getItem(storageKey));
  const [user, setUser] = useState(null);
  const [restoreError, setRestoreError] = useState('');
  const [attempt, setAttempt] = useState(0);

  const logout = useCallback((expectedToken) => {
    if (expectedToken && sessionStorage.getItem(storageKey) !== expectedToken) return;
    sessionStorage.removeItem(storageKey);
    setToken(null);
    setUser(null);
    setRestoreError('');
  }, []);

  const request = useCallback(async (path, options) => {
    try {
      return await apiRequest(path, { ...options, token });
    } catch (error) {
      if (error.status === 401 && token && !options?.signal?.aborted) logout(token);
      throw error;
    }
  }, [token, logout]);

  useEffect(() => {
    if (!token || user) return;
    const controller = new AbortController();
    request('/auth/me', { signal: controller.signal })
      .then((account) => {
        if (!controller.signal.aborted) setUser(account);
      })
      .catch((error) => {
        if (!controller.signal.aborted && error.status !== 401) setRestoreError(error.message);
      });
    return () => controller.abort();
  }, [token, user, request, attempt]);

  async function signIn(action, body) {
    const session = await apiRequest(`/auth/${action}`, { method: 'POST', body });
    sessionStorage.setItem(storageKey, session.token);
    setToken(session.token);
    setUser(session.user);
    setRestoreError('');
  }

  function retryRestore() {
    setRestoreError('');
    setAttempt((value) => value + 1);
  }

  return <AuthContext.Provider value={{
    user, request, signIn, logout, restoring: Boolean(token && !user), restoreError, retryRestore,
  }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
