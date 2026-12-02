import { useCallback, useEffect, useMemo, useState } from 'react';
import { sectionsApi } from '../api/sectionsApi';

/** Secciones y subsecciones para el panel de administración. Cada cambio recarga la lista. */
export function useAdminSections(enabled, onUnauthorized) {
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(
    async (signal) => {
      if (!enabled) return;
      setLoading(true);
      setError('');
      try {
        setSections(await sectionsApi.list(signal));
      } catch (err) {
        if (err.name === 'AbortError') return;
        if (err.status === 401) onUnauthorized?.();
        setError(err.message);
      } finally {
        setLoading(false);
      }
    },
    [enabled, onUnauthorized],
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
      createSection: (data) => run(() => sectionsApi.createSection(data)),
      updateSection: (id, data) => run(() => sectionsApi.updateSection(id, data)),
      removeSection: (id) => run(() => sectionsApi.removeSection(id)),
      createSubsection: (data) => run(() => sectionsApi.createSubsection(data)),
      updateSubsection: (id, data) => run(() => sectionsApi.updateSubsection(id, data)),
      removeSubsection: (id) => run(() => sectionsApi.removeSubsection(id)),
    }),
    [run],
  );

  return { sections, loading, error, refresh, actions };
}
