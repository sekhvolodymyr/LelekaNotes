import React from 'react';
import { createRoot } from 'react-dom/client';
import AuthShell from './AuthShell.jsx';
import './styles.css';
import './themes.css';

class ErrorBoundary extends React.Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  render() { return this.state.error ? <main className="loading-screen"><h1>LelekaNotes</h1><p>Не вдалося відобразити запис. Локальні дані не видалено.</p><button onClick={() => location.reload()}>Перезавантажити</button></main> : this.props.children; }
}
createRoot(document.getElementById('root')).render(<React.StrictMode><ErrorBoundary><AuthShell /></ErrorBoundary></React.StrictMode>);

if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
