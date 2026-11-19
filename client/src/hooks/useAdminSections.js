import { useCallback, useEffect, useMemo, useState } from 'react';
import { sectionsApi } from '../api/sectionsApi';

/** Secciones y subsecciones para el panel de administración. Cada cambio recarga la lista. */
export function useAdminSections(apiKey, onUnauthorized) {
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(
    async (signal) => {
      if (!apiKey) return;
      setLoading(true);
      setError('');
      try {
        setSections(await sectionsApi.list(apiKey, signal));
      } catch (err) {
        if (err.name === 'AbortError') return;
        if (err.status === 401) onUnauthorized?.();
        setError(err.message);
      } finally {
        setLoading(false);
      }
    },
    [apiKey, onUnauthorized],
  );

  useEffect(() => {
    const controller = new AbortController();
    refresh(controller.signal);
    return () => controller.abort();
  }, [refresh]);

  const run = useCallback(
    async (call) => {
      try {
        await call();
      } catch (err) {
        if (err.status === 401) onUnauthorized?.();
        throw err;
      }
      await refresh();
    },
    [refresh, onUnauthorized],
  );

  const actions = useMemo(
    () => ({
      createSection: (data) => run(() => sectionsApi.createSection(apiKey, data)),
      updateSection: (id, data) => run(() => sectionsApi.updateSection(apiKey, id, data)),
      removeSection: (id) => run(() => sectionsApi.removeSection(apiKey, id)),
      createSubsection: (data) => run(() => sectionsApi.createSubsection(apiKey, data)),
      updateSubsection: (id, data) => run(() => sectionsApi.updateSubsection(apiKey, id, data)),
      removeSubsection: (id) => run(() => sectionsApi.removeSubsection(apiKey, id)),
    }),
    [apiKey, run],
  );

  return { sections, loading, error, refresh, actions };
}
