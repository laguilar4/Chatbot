import { useState } from 'react';

export default function LoginForm({ onLogin, error, busy }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const ready = username.trim() && password;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (ready) onLogin(username.trim(), password);
  };

  return (
    <form className="card login" onSubmit={handleSubmit}>
      <img className="login__logo" src="/logo.png" alt="Institución Universitaria de Barranquilla" width="240" height="58" />
      <h1 className="login__title">Panel de administración</h1>
      <p className="muted login__text">Ingresa con tu usuario para gestionar las preguntas del chatbot.</p>
      <label className="field">
        <span>Usuario</span>
        <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} autoFocus autoComplete="username" maxLength={60} />
      </label>
      <label className="field">
        <span>Contraseña</span>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
      </label>
      {error && <p className="alert alert--error">{error}</p>}
      <button type="submit" className="btn btn--primary btn--block" disabled={!ready || busy}>
        {busy ? 'Ingresando...' : 'Entrar'}
      </button>
    </form>
  );
}
