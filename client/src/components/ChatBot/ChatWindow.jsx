import { useEffect, useMemo, useRef, useState } from 'react';
import { usePublicQuestions } from '../../hooks/usePublicQuestions';
import { statsApi } from '../../api/statsApi';
import { WHATSAPP_URL } from '../../config';
import { CloseIcon, SendIcon, WhatsAppIcon } from './icons';

// Flujo del chat: menú > secciones > subsecciones > preguntas > respuesta
const VIEWS = { MENU: 'menu', SECTIONS: 'sections', SUBSECTIONS: 'subsections', QUESTIONS: 'questions' };

const INPUT_LABELS = {
  [VIEWS.SECTIONS]: 'Número de la sección',
  [VIEWS.SUBSECTIONS]: 'Número del tema',
  [VIEWS.QUESTIONS]: 'Número de la pregunta',
};

let messageId = 0;
const botMsg = (text) => ({ id: ++messageId, from: 'bot', text });
const userMsg = (text) => ({ id: ++messageId, from: 'user', text });

/** Agrupa la lista plana de la API (ya ordenada) en secciones > subsecciones > preguntas. */
function buildCatalog(questions) {
  const sections = [];
  const sectionsById = new Map();
  const subsectionsById = new Map();

  for (const q of questions) {
    let section = sectionsById.get(q.sectionId);
    if (!section) {
      section = { id: q.sectionId, name: q.sectionName, subsections: [] };
      sectionsById.set(q.sectionId, section);
      sections.push(section);
    }
    let subsection = subsectionsById.get(q.subsectionId);
    if (!subsection) {
      subsection = { id: q.subsectionId, name: q.subsectionName, questions: [] };
      subsectionsById.set(q.subsectionId, subsection);
      section.subsections.push(subsection);
    }
    subsection.questions.push(q);
  }
  return sections;
}

export default function ChatWindow({ onClose }) {
  const [view, setView] = useState(VIEWS.MENU);
  const [messages, setMessages] = useState(() => [botMsg('¡Hola! 👋 ¿Cómo podemos ayudarte? Elige una opción:')]);
  const [input, setInput] = useState('');
  const [sectionId, setSectionId] = useState(null);
  const [subsectionId, setSubsectionId] = useState(null);
  const [listVisible, setListVisible] = useState(true);

  const inFlow = view !== VIEWS.MENU;
  const { questions, status, reload } = usePublicQuestions(inFlow);
  const catalog = useMemo(() => buildCatalog(questions), [questions]);
  const section = catalog.find((s) => s.id === sectionId);
  const subsection = section?.subsections.find((s) => s.id === subsectionId);
  const hasTopics = (section?.subsections.length ?? 0) > 1;

  // Opciones numeradas del paso actual; también resuelven el número que se escribe en el campo.
  let options = [];
  if (view === VIEWS.SECTIONS) options = catalog;
  else if (view === VIEWS.SUBSECTIONS) options = section?.subsections ?? [];
  else if (view === VIEWS.QUESTIONS) options = subsection?.questions ?? [];

  const lastUserMsgRef = useRef(null);
  const inputRef = useRef(null);
  const lastUserMsgId = messages.findLast((m) => m.from === 'user')?.id;

  // Deja el último mensaje del usuario arriba para que lo que responde el bot se lea desde el inicio.
  useEffect(() => {
    lastUserMsgRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [messages, status]);

  useEffect(() => {
    if (inFlow && status === 'success') inputRef.current?.focus();
  }, [inFlow, status]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const push = (...msgs) => setMessages((prev) => [...prev, ...msgs]);

  const showSections = (label) => {
    push(userMsg(label), botMsg('Elige una sección:'));
    setView(VIEWS.SECTIONS);
    setListVisible(true);
  };

  const showQuestions = (targetSection, targetSubsection, label) => {
    push(userMsg(label), botMsg(`Preguntas sobre ${targetSubsection.name}. Elige una:`));
    setSectionId(targetSection.id);
    setSubsectionId(targetSubsection.id);
    setView(VIEWS.QUESTIONS);
    setListVisible(true);
  };

  const selectSection = (target) => {
    // Si la sección tiene un solo tema, se pasa directo a sus preguntas.
    if (target.subsections.length === 1) {
      showQuestions(target, target.subsections[0], target.name);
      return;
    }
    push(userMsg(target.name), botMsg(`¿Sobre qué tema de ${target.name}?`));
    setSectionId(target.id);
    setView(VIEWS.SUBSECTIONS);
  };

  const selectQuestion = (target) => {
    statsApi.recordClick(target.id); // para las estadísticas del panel y Power BI
    push(userMsg(target.question), botMsg(target.answer));
    setListVisible(false);
  };

  const select = (item) => {
    if (view === VIEWS.SECTIONS) selectSection(item);
    else if (view === VIEWS.SUBSECTIONS) showQuestions(section, item, item.name);
    else if (view === VIEWS.QUESTIONS) selectQuestion(item);
  };

  const backToTopics = () => {
    if (!hasTopics) {
      showSections('Cambiar de sección');
      return;
    }
    push(userMsg(`Otros temas de ${section.name}`), botMsg(`¿Sobre qué tema de ${section.name}?`));
    setView(VIEWS.SUBSECTIONS);
  };

  const showQuestionList = () => {
    push(userMsg('Ver otras preguntas'), botMsg(`Preguntas sobre ${subsection?.name ?? 'este tema'}. Elige una:`));
    setListVisible(true);
  };

  const backToMenu = () => {
    push(userMsg('Volver al menú'), botMsg('¿En qué más podemos ayudarte?'));
    setView(VIEWS.MENU);
  };

  const openWhatsApp = () => {
    window.open(WHATSAPP_URL, '_blank', 'noopener,noreferrer');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const value = input.trim();
    if (!value) return;
    setInput('');

    const item = options[Number(value) - 1];
    if (item) {
      select(item);
      return;
    }
    push(userMsg(value), botMsg(`"${value}" no es una opción válida. Escribe un número del 1 al ${options.length}.`));
  };

  // Migas de pan y acciones de navegación de cada paso
  const crumbs = [];
  if (view === VIEWS.SUBSECTIONS || view === VIEWS.QUESTIONS) crumbs.push(section?.name);
  if (view === VIEWS.QUESTIONS && hasTopics) crumbs.push(subsection?.name);

  const menuLink = { label: 'Volver al menú', onClick: backToMenu };
  const sectionsLink = { label: '← Cambiar de sección', onClick: () => showSections('Cambiar de sección') };
  let links = [menuLink];
  if (view === VIEWS.SUBSECTIONS) links = [sectionsLink, menuLink];
  if (view === VIEWS.QUESTIONS) {
    links = hasTopics
      ? [{ label: '← Otros temas de esta sección', onClick: backToTopics }, sectionsLink, menuLink]
      : [sectionsLink, menuLink];
  }

  const answered = view === VIEWS.QUESTIONS && !listVisible;

  return (
    <section className="cb-window" role="dialog" aria-label="Chat de ayuda">
      <header className="cb-header">
        <div>
          <strong>Asistente virtual</strong>
          <span className="cb-header__status">En línea</span>
        </div>
        <button type="button" className="cb-icon-btn" onClick={onClose} aria-label="Cerrar chat">
          <CloseIcon />
        </button>
      </header>

      <div className="cb-body" aria-live="polite">
        {messages.map((m) => (
          <div
            key={m.id}
            ref={m.id === lastUserMsgId ? lastUserMsgRef : undefined}
            className={`cb-msg cb-msg--${m.from}`}
          >
            {m.text}
          </div>
        ))}

        {view === VIEWS.MENU && (
          <div className="cb-options">
            <button type="button" className="cb-option" onClick={() => showSections('Preguntas')}>
              ❓ Preguntas
            </button>
            <button type="button" className="cb-option cb-option--whatsapp" onClick={openWhatsApp}>
              <WhatsAppIcon /> WhatsApp
            </button>
          </div>
        )}

        {inFlow && (
          <FlowPanel
            status={status}
            onRetry={reload}
            crumbs={crumbs.filter(Boolean)}
            items={answered ? null : options.map((o) => ({ key: o.id, label: o.question ?? o.name }))}
            emptyText={view === VIEWS.SECTIONS ? 'Aún no hay preguntas disponibles.' : 'Este tema ya no está disponible.'}
            primaryAction={answered ? { label: 'Ver otras preguntas de este tema', onClick: showQuestionList } : null}
            links={links}
            onSelect={(index) => select(options[index])}
          />
        )}
      </div>

      {inFlow && (
        <form className="cb-input" onSubmit={handleSubmit}>
          <input
            ref={inputRef}
            type="text"
            inputMode="numeric"
            placeholder="Escribe el número..."
            value={input}
            onChange={(e) => setInput(e.target.value.replace(/\D/g, ''))}
            disabled={status !== 'success' || options.length === 0}
            aria-label={INPUT_LABELS[view]}
            maxLength={5}
          />
          <button type="submit" className="cb-send" disabled={!input} aria-label="Enviar">
            <SendIcon />
          </button>
        </form>
      )}
    </section>
  );
}

/** Lista numerada del paso actual con sus acciones de navegación. `items` en null oculta la lista. */
function FlowPanel({ status, onRetry, crumbs, items, emptyText, primaryAction, links, onSelect }) {
  return (
    <div className="cb-questions">
      {crumbs.length > 0 && <p className="cb-crumb">{crumbs.join(' › ')}</p>}

      {primaryAction && (
        <button type="button" className="cb-option" onClick={primaryAction.onClick}>
          {primaryAction.label}
        </button>
      )}

      {items && status === 'loading' && <p className="cb-muted">Cargando preguntas...</p>}

      {items && status === 'error' && (
        <p className="cb-muted">
          No pudimos cargar las preguntas.{' '}
          <button type="button" className="cb-link" onClick={onRetry}>
            Reintentar
          </button>
        </p>
      )}

      {items && status === 'success' && items.length === 0 && <p className="cb-muted">{emptyText}</p>}

      {items && status === 'success' && items.length > 0 && (
        <ul className="cb-question-list">
          {items.map((item, index) => (
            <li key={item.key}>
              <button type="button" className="cb-question" onClick={() => onSelect(index)}>
                <span className="cb-question__num">{index + 1}</span>
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="cb-links">
        {links.map((link) => (
          <button key={link.label} type="button" className="cb-link" onClick={link.onClick}>
            {link.label}
          </button>
        ))}
      </div>
    </div>
  );
}
