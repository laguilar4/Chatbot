import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import LoginForm from '../components/admin/LoginForm';
import QuestionForm from '../components/admin/QuestionForm';
import QuestionTable from '../components/admin/QuestionTable';
import SectionManager from '../components/admin/SectionManager';
import StatsPanel from '../components/admin/StatsPanel';
import { useAdminQuestions } from '../hooks/useAdminQuestions';
import { useAdminSections } from '../hooks/useAdminSections';
import { questionsApi } from '../api/questionsApi';

const STORAGE_KEY = 'chatbot_admin_key';
const TABS = { QUESTIONS: 'questions', SECTIONS: 'sections', STATS: 'stats' };
const TAB_LABELS = { [TABS.QUESTIONS]: 'Preguntas', [TABS.SECTIONS]: 'Secciones', [TABS.STATS]: 'Estadísticas' };

const readKey = () => {
  try {
    return sessionStorage.getItem(STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
};

export default function AdminPage() {
  const [apiKey, setApiKey] = useState(readKey);
  const [loginError, setLoginError] = useState('');
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState(TABS.QUESTIONS);

  const logout = useCallback((message = '') => {
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch { /* noop */ }
    setApiKey('');
    setEditing(null);
    setLoginError(message);
  }, []);

  const onUnauthorized = useCallback(() => logout('Sesión inválida, ingresa la clave de nuevo.'), [logout]);
  const { questions, loading, error, refresh, create, update, remove } = useAdminQuestions(apiKey, onUnauthorized);
  const sectionsState = useAdminSections(apiKey, onUnauthorized);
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

  const handleLogin = async (key) => {
    setLoginError('');
    try {
      await questionsApi.listAll(key); // valida la clave antes de guardarla
      try {
        sessionStorage.setItem(STORAGE_KEY, key);
      } catch { /* noop */ }
      setApiKey(key);
    } catch (err) {
      setLoginError(err.status === 401 ? 'Clave incorrecta' : err.message);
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
            {apiKey && (
              <button type="button" className="btn btn--sm" onClick={() => logout()}>
                Cerrar sesión
              </button>
            )}
          </nav>
        </div>
      </header>

      {!apiKey ? (
        <LoginForm onLogin={handleLogin} error={loginError} />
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

          {tab === TABS.STATS && <StatsPanel apiKey={apiKey} onUnauthorized={onUnauthorized} />}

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
