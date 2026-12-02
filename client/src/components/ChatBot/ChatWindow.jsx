import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePublicQuestions } from '../../hooks/usePublicQuestions';
import { chatApi } from '../../api/chatApi';
import { searchQuestions } from '../../utils/search';
import { WHATSAPP_DISPLAY, WHATSAPP_URL } from '../../config';
import { CloseIcon, SendIcon, WhatsAppIcon } from './icons';

// Flujo del chat: menú > secciones > subsecciones > preguntas > respuesta, o pregunta libre (búsqueda).
const VIEWS = { MENU: 'menu', SECTIONS: 'sections', SUBSECTIONS: 'subsections', QUESTIONS: 'questions', SEARCH: 'search' };
// Paneles que se muestran al final de la conversación y ocultan el campo de texto.
const PANELS = { WHATSAPP: 'whatsapp', RATING: 'rating' };

const INPUT_LABELS = {
  [VIEWS.SECTIONS]: 'Número de la sección',
  [VIEWS.SUBSECTIONS]: 'Número del tema',
  [VIEWS.QUESTIONS]: 'Número de la pregunta',
  [VIEWS.SEARCH]: 'Escribe tu pregunta',
};

const PRIVACY_KEY = 'cb-privacidad-v1'; // localStorage: aviso aceptado en este navegador
const USED_KEY = 'cb-uso'; // sessionStorage: hubo al menos una consulta en esta sesión
const RATED_KEY = 'cb-valorado'; // sessionStorage: ya se pidió la valoración en esta sesión

const store = (area) => ({
  get: (key) => {
    try {
      return window[area].getItem(key);
    } catch {
      return null;
    }
  },
  set: (key, value) => {
    try {
      window[area].setItem(key, value);
    } catch {
      /* sin almacenamiento disponible */
    }
  },
});
const local = store('localStorage');
const session = store('sessionStorage');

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

export default function ChatWindow({ onClose, closeSignal }) {
  const [privacyAccepted, setPrivacyAccepted] = useState(() => local.get(PRIVACY_KEY) === '1');
  const [view, setView] = useState(VIEWS.MENU);
  const [panel, setPanel] = useState(null);
  const [messages, setMessages] = useState(() => [botMsg('¡Hola! 👋 ¿Cómo podemos ayudarte? Elige una opción:')]);
  const [input, setInput] = useState('');
  const [sectionId, setSectionId] = useState(null);
  const [subsectionId, setSubsectionId] = useState(null);
  const [listVisible, setListVisible] = useState(true);
  const [searchResults, setSearchResults] = useState(null);
  // Confirmación tras cada respuesta: 'ask' pregunta, 'no' ofrece alternativas, null no muestra nada.
  const [feedback, setFeedback] = useState(null);
  const [rated, setRated] = useState(false);

  // Promesa con el id de la última consulta registrada (para la confirmación y la derivación).
  const consultaRef = useRef(null);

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
  else if (view === VIEWS.SEARCH) options = searchResults ?? [];

  const lastUserMsgRef = useRef(null);
  const bodyRef = useRef(null);
  const inputRef = useRef(null);
  const lastUserMsgId = messages.findLast((m) => m.from === 'user')?.id;

  // Deja el último mensaje del usuario arriba para que lo que responde el bot se lea desde el inicio.
  useEffect(() => {
    lastUserMsgRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [messages, status]);

  // Los paneles (WhatsApp, valoración) aparecen al final: se desplaza hasta ellos.
  useEffect(() => {
    if (panel) bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight, behavior: 'smooth' });
  }, [panel]);

  useEffect(() => {
    if (inFlow && status === 'success' && !panel) inputRef.current?.focus();
  }, [inFlow, status, view, panel]);

  /** Al cerrar, si hubo consultas y aún no se valoró la sesión, se pide la valoración de 1 a 5. */
  const requestClose = useCallback(() => {
    if (panel === PANELS.RATING || session.get(USED_KEY) !== '1' || session.get(RATED_KEY) === '1') {
      onClose();
      return;
    }
    setPanel(PANELS.RATING);
  }, [panel, onClose]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && requestClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [requestClose]);

  // El botón flotante (X) también pasa por requestClose.
  const firstSignal = useRef(closeSignal);
  useEffect(() => {
    if (closeSignal !== firstSignal.current) requestClose();
  }, [closeSignal]); // eslint-disable-line react-hooks/exhaustive-deps

  const push = (...msgs) => setMessages((prev) => [...prev, ...msgs]);

  const track = (promise) => {
    consultaRef.current = promise;
    session.set(USED_KEY, '1');
  };

  const acceptPrivacy = () => {
    local.set(PRIVACY_KEY, '1');
    setPrivacyAccepted(true);
  };

  const showSections = (label) => {
    push(userMsg(label), botMsg('Elige una sección:'));
    setView(VIEWS.SECTIONS);
    setListVisible(true);
    setFeedback(null);
  };

  const showQuestions = (targetSection, targetSubsection, label) => {
    push(userMsg(label), botMsg(`Preguntas sobre ${targetSubsection.name}. Elige una:`));
    setSectionId(targetSection.id);
    setSubsectionId(targetSubsection.id);
    setView(VIEWS.QUESTIONS);
    setListVisible(true);
    setFeedback(null);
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
    track(chatApi.recordConsulta({ questionId: target.id, origin: 'menu' }));
    push(userMsg(target.question), botMsg(target.answer));
    setListVisible(false);
    setFeedback('ask');
  };

  // ---------- Pregunta libre ----------
  const startSearch = (label = 'Escribir mi pregunta') => {
    push(
      userMsg(label),
      botMsg('Escribe tu pregunta con tus propias palabras y buscaré la respuesta. Por favor, no incluyas datos personales.'),
    );
    setView(VIEWS.SEARCH);
    setSearchResults(null);
    setListVisible(true);
    setFeedback(null);
  };

  const runSearch = (text) => {
    const results = searchQuestions(questions, text);
    track(chatApi.recordConsulta({ origin: 'pregunta_libre', queryText: text }));
    push(
      userMsg(text),
      botMsg(
        results.length
          ? 'Encontré estas preguntas relacionadas. Elige la que corresponda:'
          : 'No encontré una respuesta para eso. Puedes intentarlo con otras palabras o hablar con un asesor de Admisiones por WhatsApp.',
      ),
    );
    setSearchResults(results);
    setListVisible(true);
    setFeedback(null);
  };

  const pickResult = (target) => {
    const pending = consultaRef.current;
    pending?.then((id) => chatApi.answerConsulta(id, target.id));
    push(userMsg(target.question), botMsg(target.answer));
    setListVisible(false);
    setFeedback('ask');
  };

  const noneMatches = () => {
    push(
      userMsg('Ninguna responde mi duda'),
      botMsg('Lamento no tener esa respuesta todavía. Puedes intentarlo con otras palabras o hablar con un asesor de Admisiones por WhatsApp.'),
    );
    setSearchResults([]);
  };

  const select = (item) => {
    if (view === VIEWS.SECTIONS) selectSection(item);
    else if (view === VIEWS.SUBSECTIONS) showQuestions(section, item, item.name);
    else if (view === VIEWS.QUESTIONS) selectQuestion(item);
    else if (view === VIEWS.SEARCH) pickResult(item);
  };

  // ---------- ¿Resolvió tu duda? ----------
  const answerFeedback = (resolved) => {
    consultaRef.current?.then((id) => chatApi.sendFeedback(id, resolved));
    if (resolved) {
      push(userMsg('Sí'), botMsg('¡Me alegra haberte ayudado! 😊'));
      setFeedback(null);
    } else {
      push(
        userMsg('No'),
        botMsg('Lamento que no te haya servido. Puedes escribir tu pregunta con otras palabras o hablar con un asesor de Admisiones por WhatsApp.'),
      );
      setFeedback('no');
    }
  };

  // ---------- WhatsApp ----------
  const requestWhatsApp = () => setPanel(PANELS.WHATSAPP);

  const continueToWhatsApp = () => {
    // Se abre primero (dentro del clic) para que el navegador no bloquee la ventana.
    window.open(WHATSAPP_URL, '_blank', 'noopener,noreferrer');
    const pending = consultaRef.current;
    if (pending) pending.then((id) => chatApi.recordDerivation(id));
    else chatApi.recordDerivation(null);
    session.set(USED_KEY, '1');
    setPanel(null);
    setFeedback(null);
    push(botMsg('Abrimos WhatsApp en una pestaña nueva. Si quieres, puedes seguir consultando aquí.'));
  };

  // ---------- Valoración ----------
  const rate = (value) => {
    chatApi.rate(value);
    session.set(RATED_KEY, '1');
    setRated(true);
    setTimeout(onClose, 1200);
  };

  const skipRating = () => {
    session.set(RATED_KEY, '1');
    onClose();
  };

  const backToTopics = () => {
    if (!hasTopics) {
      showSections('Cambiar de sección');
      return;
    }
    push(userMsg(`Otros temas de ${section.name}`), botMsg(`¿Sobre qué tema de ${section.name}?`));
    setView(VIEWS.SUBSECTIONS);
    setFeedback(null);
  };

  const showQuestionList = () => {
    push(userMsg('Ver otras preguntas'), botMsg(`Preguntas sobre ${subsection?.name ?? 'este tema'}. Elige una:`));
    setListVisible(true);
    setFeedback(null);
  };

  const backToMenu = () => {
    push(userMsg('Volver al menú'), botMsg('¿En qué más podemos ayudarte?'));
    setView(VIEWS.MENU);
    setFeedback(null);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const value = input.trim();
    if (!value) return;
    setInput('');

    const item = /^\d+$/.test(value) && listVisible ? options[Number(value) - 1] : null;
    if (item) {
      select(item);
      return;
    }
    if (view === VIEWS.SEARCH) {
      runSearch(value);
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
  const searchLink = { label: '✍️ Escribir mi pregunta', onClick: () => startSearch() };
  let links = [menuLink];
  if (view === VIEWS.SUBSECTIONS) links = [sectionsLink, menuLink];
  if (view === VIEWS.QUESTIONS) {
    links = hasTopics
      ? [{ label: '← Otros temas de esta sección', onClick: backToTopics }, sectionsLink, searchLink, menuLink]
      : [sectionsLink, searchLink, menuLink];
  }
  if (view === VIEWS.SEARCH) links = [{ label: '❓ Ver las preguntas por sección', onClick: () => showSections('Ver las preguntas por sección') }, menuLink];

  const answered = (view === VIEWS.QUESTIONS || view === VIEWS.SEARCH) && !listVisible;
  let primaryAction = null;
  if (view === VIEWS.QUESTIONS && answered) primaryAction = { label: 'Ver otras preguntas de este tema', onClick: showQuestionList };
  if (view === VIEWS.SEARCH && answered) primaryAction = { label: 'Hacer otra pregunta', onClick: () => startSearch('Hacer otra pregunta') };

  const searchWaiting = view === VIEWS.SEARCH && searchResults === null;
  const showList = !answered && !searchWaiting;
  const inputDisabled = status !== 'success' || (view !== VIEWS.SEARCH && options.length === 0);

  if (!privacyAccepted) {
    return (
      <section className="cb-window" role="dialog" aria-label="Chat de ayuda">
        <ChatHeader onClose={onClose} />
        <PrivacyNotice onAccept={acceptPrivacy} onClose={onClose} />
      </section>
    );
  }

  return (
    <section className="cb-window" role="dialog" aria-label="Chat de ayuda">
      <ChatHeader onClose={requestClose} />

      <div className="cb-body" ref={bodyRef} aria-live="polite">
        {messages.map((m) => (
          <div
            key={m.id}
            ref={m.id === lastUserMsgId ? lastUserMsgRef : undefined}
            className={`cb-msg cb-msg--${m.from}`}
          >
            {m.text}
          </div>
        ))}

        {view === VIEWS.MENU && !panel && (
          <div className="cb-options cb-options--menu">
            <button type="button" className="cb-option" onClick={() => showSections('Preguntas')}>
              ❓ Preguntas
            </button>
            <button type="button" className="cb-option" onClick={() => startSearch()}>
              ✍️ Escribir mi pregunta
            </button>
            <button type="button" className="cb-option cb-option--whatsapp" onClick={requestWhatsApp}>
              <WhatsAppIcon /> WhatsApp
            </button>
          </div>
        )}

        {inFlow && !panel && (
          <FlowPanel
            status={status}
            onRetry={reload}
            crumbs={crumbs.filter(Boolean)}
            items={showList ? options.map((o) => ({ key: o.id, label: o.question ?? o.name })) : null}
            emptyText={
              view === VIEWS.SEARCH
                ? null
                : view === VIEWS.SECTIONS
                  ? 'Aún no hay preguntas disponibles.'
                  : 'Este tema ya no está disponible.'
            }
            extra={
              <>
                {feedback === 'ask' && <FeedbackPrompt onAnswer={answerFeedback} />}
                {feedback === 'no' && (
                  <div className="cb-options">
                    <button type="button" className="cb-option" onClick={() => startSearch('Escribir mi pregunta')}>
                      ✍️ Escribir mi pregunta
                    </button>
                    <button type="button" className="cb-option cb-option--whatsapp" onClick={requestWhatsApp}>
                      <WhatsAppIcon /> WhatsApp
                    </button>
                  </div>
                )}
                {view === VIEWS.SEARCH && showList && searchResults?.length > 0 && (
                  <button type="button" className="cb-link" onClick={noneMatches}>
                    Ninguna responde mi duda
                  </button>
                )}
                {view === VIEWS.SEARCH && searchResults?.length === 0 && (
                  <button type="button" className="cb-option cb-option--whatsapp" onClick={requestWhatsApp}>
                    <WhatsAppIcon /> Hablar con un asesor
                  </button>
                )}
              </>
            }
            primaryAction={primaryAction}
            links={links}
            onSelect={(index) => select(options[index])}
          />
        )}

        {panel === PANELS.WHATSAPP && (
          <div className="cb-panel" role="group" aria-label="Pasar a WhatsApp">
            <p className="cb-panel__title">Vas a salir del asistente</p>
            <p>
              Te comunicaremos con un asesor de Admisiones por WhatsApp ({WHATSAPP_DISPLAY}). Esa conversación ocurre
              fuera de este sistema y no queda registrada aquí.
            </p>
            <div className="cb-options">
              <button type="button" className="cb-option" onClick={() => setPanel(null)}>
                Cancelar
              </button>
              <button type="button" className="cb-option cb-option--whatsapp" onClick={continueToWhatsApp}>
                <WhatsAppIcon /> Continuar
              </button>
            </div>
          </div>
        )}

        {panel === PANELS.RATING && (
          <div className="cb-panel" role="group" aria-label="Valoración">
            {rated ? (
              <p className="cb-panel__title">¡Gracias por tu valoración! 💙</p>
            ) : (
              <>
                <p className="cb-panel__title">Antes de irte, ¿cómo calificarías tu experiencia?</p>
                <p className="cb-muted">1 = muy mala · 5 = excelente</p>
                <div className="cb-rating">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" className="cb-rating__btn" onClick={() => rate(n)} aria-label={`${n} de 5`}>
                      {n}
                    </button>
                  ))}
                </div>
                <button type="button" className="cb-link" onClick={skipRating}>
                  Omitir y cerrar
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {inFlow && !panel && (
        <form className="cb-input" onSubmit={handleSubmit}>
          <input
            ref={inputRef}
            type="text"
            inputMode={view === VIEWS.SEARCH ? 'text' : 'numeric'}
            placeholder={view === VIEWS.SEARCH ? 'Escribe tu pregunta...' : 'Escribe el número...'}
            value={input}
            onChange={(e) => setInput(view === VIEWS.SEARCH ? e.target.value : e.target.value.replace(/\D/g, ''))}
            disabled={inputDisabled}
            aria-label={INPUT_LABELS[view]}
            maxLength={view === VIEWS.SEARCH ? 300 : 5}
          />
          <button type="submit" className="cb-send" disabled={!input.trim()} aria-label="Enviar">
            <SendIcon />
          </button>
        </form>
      )}
    </section>
  );
}

function ChatHeader({ onClose }) {
  return (
    <header className="cb-header">
      <div>
        <strong>Asistente virtual</strong>
        <span className="cb-header__status">En línea</span>
      </div>
      <button type="button" className="cb-icon-btn" onClick={onClose} aria-label="Cerrar chat">
        <CloseIcon />
      </button>
    </header>
  );
}

/** Aviso de privacidad (Ley 1581 de 2012) antes de usar el chat por primera vez. */
function PrivacyNotice({ onAccept, onClose }) {
  return (
    <div className="cb-body cb-privacy">
      <p className="cb-panel__title">Aviso de privacidad</p>
      <p>
        Para mejorar la información de Admisiones, este asistente registra de forma anónima las preguntas que consultas o
        escribes, la fecha y la <strong>ciudad aproximada</strong> desde donde te conectas.
      </p>
      <ul>
        <li>No guardamos tu dirección IP: solo se usa un instante para estimar la ciudad.</li>
        <li>No pedimos tu nombre, documento, teléfono ni correo. Por favor, no los escribas en el chat.</li>
        <li>Los datos se analizan de forma agregada, conforme a la Ley 1581 de 2012 y a la política de protección de datos de la institución.</li>
      </ul>
      <p className="cb-muted">
        Ubicación aproximada:{' '}
        <a href="https://db-ip.com" target="_blank" rel="noopener noreferrer">IP Geolocation by DB-IP</a>
      </p>
      <div className="cb-options">
        <button type="button" className="cb-option" onClick={onClose}>
          Ahora no
        </button>
        <button type="button" className="cb-option cb-option--primary" onClick={onAccept}>
          Acepto y continuar
        </button>
      </div>
    </div>
  );
}

function FeedbackPrompt({ onAnswer }) {
  return (
    <div className="cb-feedback" role="group" aria-label="¿Esta respuesta resolvió tu duda?">
      <span>¿Esta respuesta resolvió tu duda?</span>
      <div className="cb-feedback__actions">
        <button type="button" className="cb-chip" onClick={() => onAnswer(true)}>👍 Sí</button>
        <button type="button" className="cb-chip" onClick={() => onAnswer(false)}>👎 No</button>
      </div>
    </div>
  );
}

/** Lista numerada del paso actual con sus acciones de navegación. `items` en null oculta la lista. */
function FlowPanel({ status, onRetry, crumbs, items, emptyText, extra, primaryAction, links, onSelect }) {
  return (
    <div className="cb-questions">
      {crumbs.length > 0 && <p className="cb-crumb">{crumbs.join(' › ')}</p>}

      {extra}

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

      {items && status === 'success' && items.length === 0 && emptyText && <p className="cb-muted">{emptyText}</p>}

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
