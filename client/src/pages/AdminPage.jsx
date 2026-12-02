import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import LoginForm from '../components/admin/LoginForm';
import QuestionForm from '../components/admin/QuestionForm';
import QuestionTable from '../components/admin/QuestionTable';
import SectionManager from '../components/admin/SectionManager';
import StatsPanel from '../components/admin/StatsPanel';
import AuditPanel from '../components/admin/AuditPanel';
import { useAdminQuestions } from '../hooks/useAdminQuestions';
import { useAdminSections } from '../hooks/useAdminSections';
import { authApi } from '../api/authApi';

const TABS = { QUESTIONS: 'questions', SECTIONS: 'sections', STATS: 'stats', AUDIT: 'audit' };
const TAB_LABELS = {
  [TABS.QUESTIONS]: 'Preguntas',
  [TABS.SECTIONS]: 'Secciones',
  [TABS.STATS]: 'Estadísticas',
  [TABS.AUDIT]: 'Auditoría',
};

export default function AdminPage() {
  // Usuario con sesión iniciada (la sesión vive en una cookie HttpOnly que el navegador envía sola).
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const [loggingIn, setLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState(TABS.QUESTIONS);

  // Al abrir el panel se comprueba si ya hay una sesión vigente.
  useEffect(() => {
    const controller = new AbortController();
    authApi
      .me(controller.signal)
      .then((me) => setUser(me))
      .catch(() => {})
      .finally(() => setChecking(false));
    return () => controller.abort();
  }, []);

  const endSession = useCallback((message = '') => {
    setUser(null);
    setEditing(null);
    setLoginError(message);
  }, []);

  const logout = async () => {
    await authApi.logout().catch(() => {});
    endSession();
  };

  const onUnauthorized = useCallback(() => endSession('Tu sesión venció. Ingresa de nuevo.'), [endSession]);
  const enabled = Boolean(user);
  const { questions, loading, error, refresh, create, update, remove } = useAdminQuestions(enabled, onUnauthorized);
  const sectionsState = useAdminSections(enabled, onUnauthorized);
  const { sections, refresh: refreshSections } = sectionsState;

  const nextNumber = useMemo(
    () => questions.reduce((max, q) => Math.max(max, q.optionNumber), 0) + 1,
    [questions],
  );
  const activeCount = useMemo(() => questions.filter((q) => q.isActive).length, [questions]);

  // Los cambios de secciones renombran o reordenan preguntas; se recargan ambas listas.
  const sectionActions = useMemo(() => {
    const withRefresh = (fn) => async (...args) => {
      await fn(...args);
      await refresh();
    };
    return Object.fromEntries(Object.entries(sectionsState.actions).map(([name, fn]) => [name, withRefresh(fn)]));
  }, [sectionsState.actions, refresh]);

  const handleLogin = async (username, password) => {
    setLoginError('');
    setLoggingIn(true);
    try {
      setUser(await authApi.login(username, password));
    } catch (err) {
      setLoginError(err.message);
    } finally {
      setLoggingIn(false);
    }
  };

  const flash = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3000);
  };

  const handleSubmit = async (data) => {
    if (editing) {
      await update(editing.id, data);
      setEditing(null);
      flash('Pregunta actualizada');
    } else {
      await create(data);
      flash('Pregunta creada');
    }
    refreshSections(); // actualiza el conteo de preguntas por subsección
  };

  const handleDelete = async (id) => {
    try {
      await remove(id);
      if (editing?.id === id) setEditing(null);
      flash('Pregunta eliminada');
      refreshSections();
    } catch (err) {
      flash(`Error: ${err.message}`);
    }
  };

  return (
    <div className="admin-page">
      <header className="admin-topbar">
        <div className="admin-topbar__inner">
          <Link to="/" className="admin-topbar__brand">
            <img src="/logo.png" alt="Institución Universitaria de Barranquilla" width="167" height="40" />
          </Link>
          <nav className="admin-topbar__nav">
            <Link to="/" className="btn btn--ghost btn--sm">Ver sitio</Link>
            {user && (
              <>
                <span className="muted admin-topbar__user">{user.username}</span>
                <button type="button" className="btn btn--sm" onClick={logout}>
                  Cerrar sesión
                </button>
              </>
            )}
          </nav>
        </div>
      </header>

      {checking ? (
        <p className="muted admin__checking">Cargando...</p>
      ) : !user ? (
        <LoginForm onLogin={handleLogin} error={loginError} busy={loggingIn} />
      ) : (
        <main className="admin">
          <div className="admin__intro">
            <div>
              <h1>Preguntas del chatbot</h1>
              <p className="muted">Organiza las preguntas por sección y subsección, y edita sus respuestas.</p>
            </div>
            <dl className="admin__stats">
              <div><dt>Secciones</dt><dd>{sections.length}</dd></div>
              <div><dt>Preguntas</dt><dd>{questions.length}</dd></div>
              <div><dt>Visibles</dt><dd>{activeCount}</dd></div>
              <div><dt>Ocultas</dt><dd>{questions.length - activeCount}</dd></div>
            </dl>
          </div>

          <div className="admin__tabs" role="tablist" aria-label="Contenido del panel">
            {Object.values(TABS).map((value) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={tab === value}
                className={`admin__tab${tab === value ? ' is-active' : ''}`}
                onClick={() => setTab(value)}
              >
                {TAB_LABELS[value]}
              </button>
            ))}
          </div>

          {tab === TABS.STATS && <StatsPanel onUnauthorized={onUnauthorized} />}

          {tab === TABS.AUDIT && <AuditPanel onUnauthorized={onUnauthorized} />}

          {tab === TABS.SECTIONS && (
            <SectionManager
              sections={sections}
              loading={sectionsState.loading}
              error={sectionsState.error}
              actions={sectionActions}
            />
          )}

          {tab === TABS.QUESTIONS && (
            <>
              {notice && <p className="alert alert--success admin__notice" role="status">{notice}</p>}
              <div className="admin__grid">
                <QuestionForm
                  initial={editing}
                  suggestedNumber={nextNumber}
                  sections={sections}
                  onSubmit={handleSubmit}
                  onCancel={() => setEditing(null)}
                />
                <section className="card">
                  <h2 className="card__title">Preguntas registradas</h2>
                  {error && <p className="alert alert--error">{error}</p>}
                  <QuestionTable
                    questions={questions}
                    loading={loading}
                    editingId={editing?.id}
                    onEdit={setEditing}
                    onDelete={handleDelete}
                  />
                </section>
              </div>
            </>
          )}
        </main>
      )}
    </div>
  );
}
