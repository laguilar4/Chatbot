import { useCallback, useEffect, useState } from 'react';
import { authApi } from '../../api/authApi';

const ACTIONS = {
  crear: 'Creó',
  editar: 'Editó',
  eliminar: 'Eliminó',
  ingreso: 'Ingresó al panel',
  salida: 'Cerró sesión',
  ingreso_fallido: 'Intento de ingreso fallido',
};
const ENTITIES = { pregunta: 'la pregunta', seccion: 'la sección', subseccion: 'la subsección' };

/** Registro de auditoría: quién cambió qué y cuándo (últimos 200 eventos). */
export default function AuditPanel({ onUnauthorized }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(
    async (signal) => {
      setLoading(true);
      setError('');
      try {
        setRows(await authApi.audit(signal));
      } catch (err) {
        if (err.name === 'AbortError') return;
        if (err.status === 401) onUnauthorized?.();
        setError(err.message);
      } finally {
        setLoading(false);
      }
    },
    [onUnauthorized],
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  return (
    <section className="card">
      <div className="audit__header">
        <h2 className="card__title">Registro de auditoría</h2>
        <button type="button" className="btn btn--sm" onClick={() => load()} disabled={loading}>
          {loading ? 'Cargando...' : 'Actualizar'}
        </button>
      </div>
      <p className="muted">Cada ingreso al panel y cada cambio en preguntas, secciones y subsecciones, con su usuario y la hora de Colombia.</p>
      {error && <p className="alert alert--error">{error}</p>}
      {!error && rows.length === 0 && !loading && <p className="muted">Todavía no hay eventos.</p>}
      {rows.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>Fecha y hora</th><th>Usuario</th><th>Acción</th><th>Detalle</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.createdAt}</td>
                  <td>{r.username}</td>
                  <td>{ACTIONS[r.action] ?? r.action} {r.entity ? ENTITIES[r.entity] ?? r.entity : ''}</td>
                  <td>{r.summary ?? (r.entityId ? `#${r.entityId}` : '—')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
