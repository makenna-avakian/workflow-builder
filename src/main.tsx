import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Global styles first so component and app styles can override them.
import './styles/global.css';
import { App } from './app/App';

const container = document.getElementById('root');
if (!container) throw new Error('Missing #root element');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
