import { useEffect, useState } from 'react';
import { useAuth } from '../services/auth.jsx';

export function useApiResource(path, refreshKey) {
  const { request } = useAuth();
  const [state, setState] = useState(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    request(path, { signal: controller.signal }).then((data) => {
      if (!controller.signal.aborted) setState({ path, request, revision, refreshKey, data });
    }).catch((error) => {
      if (!controller.signal.aborted) setState({ path, request, revision, refreshKey, error });
    });
    return () => controller.abort();
  }, [path, request, revision, refreshKey]);

  const current = state?.path === path && state.request === request ? state : null;
  const settled = current?.revision === revision && current.refreshKey === refreshKey;
  return {
    data: current?.data,
    error: settled ? current.error : null,
    loading: Boolean(path && !settled),
    refresh: () => setRevision((value) => value + 1),
  };
}
