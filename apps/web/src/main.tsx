import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { preferenceSync } from './settings/preferences';
import './styles.css';

// Con cuenta, las preferencias guardadas en el servidor se aplican en cuanto carga la sesión, en cualquier página.
preferenceSync.connect();

const root = document.getElementById('root');
if (!root) throw new Error('Falta el elemento #root');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
