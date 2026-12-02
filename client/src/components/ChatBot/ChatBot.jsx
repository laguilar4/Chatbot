import { useEffect, useState } from 'react';
import ChatWindow from './ChatWindow';
import { OwlShieldIcon, CloseIcon } from './icons';
import './ChatBot.css';

// Burbuja de bienvenida: se muestra solo la primera vez que alguien entra a la página.
const TIP_KEY = 'cb-tip-visto';
const TIP_DELAY_MS = 1200;

function tipAlreadySeen() {
  try {
    return localStorage.getItem(TIP_KEY) === '1';
  } catch {
    return false;
  }
}

function markTipSeen() {
  try {
    localStorage.setItem(TIP_KEY, '1');
  } catch {
    // Sin almacenamiento (modo privado o bloqueado): la burbuja puede volver a salir, no pasa nada.
  }
}

export default function ChatBot() {
  const [open, setOpen] = useState(false);
  const [showTip, setShowTip] = useState(false);
  // Cada clic en la X flotante pide a la ventana que se cierre (y pida la valoración si corresponde).
  const [closeSignal, setCloseSignal] = useState(0);

  useEffect(() => {
    if (tipAlreadySeen()) return undefined;
    const timer = setTimeout(() => setShowTip(true), TIP_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  const dismissTip = () => {
    setShowTip(false);
    markTipSeen();
  };

  const toggleChat = () => {
    if (showTip) dismissTip();
    if (open) setCloseSignal((n) => n + 1);
    else setOpen(true);
  };

  const openFromTip = () => {
    dismissTip();
    setOpen(true);
  };

  return (
    <div className="cb-root">
      {open && <ChatWindow onClose={() => setOpen(false)} closeSignal={closeSignal} />}

      {showTip && !open && (
        <div className="cb-tip" role="dialog" aria-labelledby="cb-tip-title" aria-describedby="cb-tip-text">
          <button type="button" className="cb-tip__close" aria-label="Cerrar ayuda" onClick={dismissTip}>
            <CloseIcon />
          </button>
          <p id="cb-tip-title" className="cb-tip__title">👋 ¿Tienes dudas? ¡Aquí estoy!</p>
          <p id="cb-tip-text" className="cb-tip__text">
            Soy el <strong>asistente virtual</strong>. Haz clic en el <strong>búho</strong> de abajo para abrir el chat y
            elegir un tema: inscripciones, matrículas, pagos, calificaciones y más. Si no encuentras tu respuesta, puedes
            escribirle a un asesor por WhatsApp.
          </p>
          <div className="cb-tip__actions">
            <button type="button" className="cb-tip__btn cb-tip__btn--ghost" onClick={dismissTip}>
              Entendido
            </button>
            <button type="button" className="cb-tip__btn" onClick={openFromTip}>
              Abrir el chat
            </button>
          </div>
        </div>
      )}

      <button
        type="button"
        className={[open ? 'cb-bubble' : 'cb-bubble cb-bubble--badge', showTip && !open ? 'cb-bubble--pulse' : '']
          .join(' ')
          .trim()}
        aria-label={open ? 'Cerrar chat' : 'Abrir chat del asistente virtual'}
        aria-expanded={open}
        onClick={toggleChat}
      >
        {open ? <CloseIcon /> : <OwlShieldIcon size={64} />}
      </button>
    </div>
  );
}
