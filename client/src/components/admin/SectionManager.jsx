import { useRef, useState } from 'react';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** Formulario en línea para crear o editar una sección o subsección. */
function ItemForm({ initial, parents, submitLabel, resetOnSuccess = false, onSubmit, onCancel }) {
  const empty = { name: '', sortOrder: '', isActive: true, parentId: initial?.parentId ?? '' };
  const [values, setValues] = useState(() => ({
    name: initial?.name ?? '',
    sortOrder: initial?.sortOrder != null ? String(initial.sortOrder) : '',
    isActive: initial?.isActive ?? true,
    parentId: initial?.parentId != null ? String(initial.parentId) : '',
  }));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setValues((v) => ({ ...v, [name]: type === 'checkbox' ? checked : value }));
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (values.name.trim().length < 2) {
      setError('El nombre debe tener al menos 2 caracteres');
      return;
    }
    setSaving(true);
    try {
      await onSubmit({
        name: values.name.trim(),
        sortOrder: values.sortOrder === '' ? 0 : Number(values.sortOrder),
        isActive: values.isActive,
        ...(parents && { sectionId: Number(values.parentId) }),
      });
      if (resetOnSuccess) setValues(empty);
    } catch (err) {
      setError(err.details?.[0]?.message ?? err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="sec-form" onSubmit={handleSubmit} noValidate>
      <input
        name="name"
        className="sec-form__name"
        placeholder="Nombre"
        aria-label="Nombre"
        maxLength={120}
        value={values.name}
        onChange={handleChange}
        autoFocus={!resetOnSuccess}
      />
      <input
        name="sortOrder"
        className="sec-form__order"
        type="number"
        min="0"
        placeholder="Orden"
        aria-label="Orden"
        value={values.sortOrder}
        onChange={handleChange}
      />
      {parents && (
        <select name="parentId" aria-label="Sección" value={values.parentId} onChange={handleChange}>
          {parents.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
      )}
      <label className="checkbox sec-form__check">
        <input name="isActive" type="checkbox" checked={values.isActive} onChange={handleChange} />
        <span>Visible</span>
      </label>
      <div className="sec-form__actions">
        {onCancel && (
          <button type="button" className="btn btn--sm" onClick={onCancel} disabled={saving}>
            Cancelar
          </button>
        )}
        <button type="submit" className="btn btn--primary btn--sm" disabled={saving}>
          {saving ? 'Guardando...' : submitLabel}
        </button>
      </div>
      {error && <p className="alert alert--error sec-form__error">{error}</p>}
    </form>
  );
}

function RowActions({ confirming, onEdit, onAskDelete, onConfirm, onCancel }) {
  if (confirming) {
    return (
      <div className="sec__actions">
        <span className="muted">¿Eliminar?</span>
        <button type="button" className="btn btn--danger btn--sm" onClick={onConfirm}>Sí</button>
        <button type="button" className="btn btn--sm" onClick={onCancel}>No</button>
      </div>
    );
  }
  return (
    <div className="sec__actions">
      <button type="button" className="btn btn--sm" onClick={onEdit}>Editar</button>
      <button type="button" className="btn btn--danger btn--sm" onClick={onAskDelete}>Eliminar</button>
    </div>
  );
}

/** Administración de secciones y subsecciones (estructura del flujo del chat). */
export default function SectionManager({ sections, loading, error, actions }) {
  const [editing, setEditing] = useState(null); // { type: 'section' | 'subsection' | 'new-subsection', id }
  const [confirming, setConfirming] = useState(null); // { type, id }
  const [notice, setNotice] = useState(null); // { kind, text }
  const timer = useRef(null);

  const flash = (kind, text) => {
    clearTimeout(timer.current);
    setNotice({ kind, text });
    timer.current = setTimeout(() => setNotice(null), 4000);
  };

  const isEditing = (type, id) => editing?.type === type && editing.id === id;
  const isConfirming = (type, id) => confirming?.type === type && confirming.id === id;

  const save = (call, message) => async (data) => {
    await call(data);
    setEditing(null);
    flash('success', message);
  };

  const remove = async (type, id) => {
    try {
      if (type === 'section') await actions.removeSection(id);
      else await actions.removeSubsection(id);
      flash('success', type === 'section' ? 'Sección eliminada' : 'Subsección eliminada');
    } catch (err) {
      flash('error', err.message);
    } finally {
      setConfirming(null);
    }
  };

  const rowActions = (type, id, onEdit) => (
    <RowActions
      confirming={isConfirming(type, id)}
      onEdit={() => {
        setConfirming(null);
        onEdit();
      }}
      onAskDelete={() => setConfirming({ type, id })}
      onConfirm={() => remove(type, id)}
      onCancel={() => setConfirming(null)}
    />
  );

  return (
    <section className="card">
      <h2 className="card__title">Secciones y subsecciones</h2>
      <p className="muted sec-intro">
        El chat muestra primero las secciones, luego sus subsecciones y al final las preguntas. Solo aparecen las
        visibles que tienen al menos una pregunta visible, ordenadas de menor a mayor número de orden.
      </p>

      {notice && (
        <p className={`alert alert--${notice.kind}`} role="status">{notice.text}</p>
      )}
      {error && <p className="alert alert--error">{error}</p>}

      <div className="sec-new">
        <h3>Nueva sección</h3>
        <ItemForm
          submitLabel="Agregar sección"
          resetOnSuccess
          onSubmit={async (data) => {
            await actions.createSection(data);
            flash('success', 'Sección creada');
          }}
        />
      </div>

      {loading && sections.length === 0 && <p className="muted">Cargando...</p>}
      {!loading && sections.length === 0 && <p className="muted">Todavía no hay secciones.</p>}

      <ul className="sec-list">
        {sections.map((section) => (
          <li key={section.id} className="sec">
            {isEditing('section', section.id) ? (
              <ItemForm
                initial={section}
                submitLabel="Guardar"
                onCancel={() => setEditing(null)}
                onSubmit={save((data) => actions.updateSection(section.id, data), 'Sección actualizada')}
              />
            ) : (
              <div className="sec__row sec__row--section">
                <span className="sec__order" title="Orden">{section.sortOrder}</span>
                <strong className="sec__name">{section.name}</strong>
                {!section.isActive && <span className="status status--off">Oculta</span>}
                <span className="sec__meta">{plural(section.subsections.length, 'subsección', 'subsecciones')}</span>
                {rowActions('section', section.id, () => setEditing({ type: 'section', id: section.id }))}
              </div>
            )}

            <ul className="sec__subs">
              {section.subsections.map((sub) => (
                <li key={sub.id}>
                  {isEditing('subsection', sub.id) ? (
                    <ItemForm
                      initial={{ ...sub, parentId: sub.sectionId }}
                      parents={sections}
                      submitLabel="Guardar"
                      onCancel={() => setEditing(null)}
                      onSubmit={save((data) => actions.updateSubsection(sub.id, data), 'Subsección actualizada')}
                    />
                  ) : (
                    <div className="sec__row">
                      <span className="sec__order" title="Orden">{sub.sortOrder}</span>
                      <span className="sec__name">{sub.name}</span>
                      {!sub.isActive && <span className="status status--off">Oculta</span>}
                      <span className="sec__meta">{plural(sub.questionCount, 'pregunta', 'preguntas')}</span>
                      {rowActions('subsection', sub.id, () => setEditing({ type: 'subsection', id: sub.id }))}
                    </div>
                  )}
                </li>
              ))}
              <li>
                {isEditing('new-subsection', section.id) ? (
                  <ItemForm
                    initial={{ parentId: section.id }}
                    parents={sections}
                    submitLabel="Agregar"
                    onCancel={() => setEditing(null)}
                    onSubmit={save((data) => actions.createSubsection(data), 'Subsección creada')}
                  />
                ) : (
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={() => setEditing({ type: 'new-subsection', id: section.id })}
                  >
                    + Agregar subsección
                  </button>
                )}
              </li>
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}
