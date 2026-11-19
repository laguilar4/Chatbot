import { useEffect, useState } from 'react';

const EMPTY = { subsectionId: '', optionNumber: '', question: '', answer: '', isActive: true };

function validate(values) {
  const errors = {};
  if (!values.subsectionId) errors.subsectionId = 'Elige una subsección';
  const n = Number(values.optionNumber);
  if (!values.optionNumber) errors.optionNumber = 'El número es obligatorio';
  else if (!Number.isInteger(n) || n < 1) errors.optionNumber = 'Debe ser un entero mayor a 0';
  if (values.question.trim().length < 3) errors.question = 'Mínimo 3 caracteres';
  if (!values.answer.trim()) errors.answer = 'La respuesta es obligatoria';
  return errors;
}

/**
 * Formulario para crear o editar una pregunta.
 * `initial` = pregunta a editar (o null para crear). `suggestedNumber` se usa al crear.
 * `sections` = secciones con sus subsecciones, para elegir dónde aparece la pregunta en el chat.
 */
export default function QuestionForm({ initial, suggestedNumber, sections = [], onSubmit, onCancel }) {
  const isEdit = Boolean(initial);
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    // Al crear se conserva la última subsección elegida para cargar varias preguntas seguidas.
    setValues((current) =>
      initial
        ? {
            subsectionId: String(initial.subsectionId),
            optionNumber: String(initial.optionNumber),
            question: initial.question,
            answer: initial.answer,
            isActive: initial.isActive,
          }
        : { ...EMPTY, subsectionId: current.subsectionId, optionNumber: suggestedNumber ? String(suggestedNumber) : '' },
    );
    setErrors({});
    setServerError('');
  }, [initial, suggestedNumber]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setValues((v) => ({ ...v, [name]: type === 'checkbox' ? checked : value }));
    setErrors((err) => ({ ...err, [name]: undefined }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validation = validate(values);
    setErrors(validation);
    if (Object.keys(validation).length) return;

    setSubmitting(true);
    setServerError('');
    try {
      await onSubmit({
        subsectionId: Number(values.subsectionId),
        optionNumber: Number(values.optionNumber),
        question: values.question.trim(),
        answer: values.answer.trim(),
        isActive: values.isActive,
      });
      if (!isEdit) setValues((v) => ({ ...v, question: '', answer: '' }));
    } catch (err) {
      if (err.details) {
        setErrors(Object.fromEntries(err.details.map((d) => [d.field, d.message])));
      }
      setServerError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className={`card admin__form${isEdit ? ' admin__form--editing' : ''}`} onSubmit={handleSubmit} noValidate>
      <h2 className="card__title">{isEdit ? `Editar pregunta #${initial.optionNumber}` : 'Nueva pregunta'}</h2>

      <label className="field">
        <span>Sección › Subsección</span>
        <select name="subsectionId" value={values.subsectionId} onChange={handleChange} aria-invalid={!!errors.subsectionId}>
          <option value="">Elige dónde aparece en el chat...</option>
          {sections.map((section) => (
            <optgroup key={section.id} label={section.name}>
              {section.subsections.map((sub) => (
                <option key={sub.id} value={sub.id}>{sub.name}</option>
              ))}
            </optgroup>
          ))}
        </select>
        {errors.subsectionId && <small className="field__error">{errors.subsectionId}</small>}
        {sections.every((section) => section.subsections.length === 0) && (
          <small className="field__hint">Primero crea una sección y una subsección en la pestaña Secciones.</small>
        )}
      </label>

      <label className="field field--small">
        <span>Número de pregunta</span>
        <input name="optionNumber" type="number" min="1" step="1" value={values.optionNumber} onChange={handleChange} aria-invalid={!!errors.optionNumber} />
        {errors.optionNumber && <small className="field__error">{errors.optionNumber}</small>}
        <small className="field__hint">Único. Ordena las preguntas dentro de su subsección.</small>
      </label>

      <label className="field">
        <span>Pregunta</span>
        <input name="question" type="text" maxLength={255} value={values.question} onChange={handleChange} placeholder="¿Cuál es el horario de atención?" aria-invalid={!!errors.question} />
        {errors.question && <small className="field__error">{errors.question}</small>}
      </label>

      <label className="field">
        <span>Respuesta</span>
        <textarea name="answer" rows={5} maxLength={5000} value={values.answer} onChange={handleChange} placeholder="Atendemos de lunes a viernes..." aria-invalid={!!errors.answer} />
        {errors.answer && <small className="field__error">{errors.answer}</small>}
      </label>

      <label className="checkbox">
        <input name="isActive" type="checkbox" checked={values.isActive} onChange={handleChange} />
        <span>Visible en el chatbot</span>
      </label>

      {serverError && <p className="alert alert--error">{serverError}</p>}

      <div className="actions">
        {isEdit && (
          <button type="button" className="btn" onClick={onCancel} disabled={submitting}>
            Cancelar
          </button>
        )}
        <button type="submit" className="btn btn--primary" disabled={submitting}>
          {submitting ? 'Guardando...' : isEdit ? 'Guardar cambios' : 'Agregar pregunta'}
        </button>
      </div>
    </form>
  );
}
