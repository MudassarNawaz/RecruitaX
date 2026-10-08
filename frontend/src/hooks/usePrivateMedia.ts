import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { mediaApi } from '../api/media.api';
import { useAuthStore } from '../store/authStore';

export function usePrivateMedia(paths: (string | null | undefined)[]) {
  const key = JSON.stringify([...new Set(paths.filter((p): p is string => Boolean(p)))].sort());
  const token = useAuthStore(state => state.token);
  const [access, setAccess] = useState<{ key: string; token: string | null; urls: Record<string, string> }>({ key: '', token: null, urls: {} });
  useEffect(() => {
    if (!token || key === '[]') return;
    const controller = new AbortController();
    const refresh = async () => {
      try {
        const urls = await mediaApi.access(JSON.parse(key) as string[], controller.signal);
        if (!controller.signal.aborted) setAccess({ key, token, urls });
      } catch {
        if (!controller.signal.aborted) toast.error('Could not load private files. Refresh this page to retry.', { id: 'private-media' });
      }
    };
    void refresh();
    const timer = window.setInterval(() => { void refresh(); }, 240_000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [key, token]);
  return (path: string | null | undefined): string | undefined =>
    path && access.key === key && access.token === token ? access.urls[path] : undefined;
}
