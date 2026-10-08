// src/main.tsx
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import App from './App';
import './styles/globals.css';
import './styles/components.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
      <Toaster
        position="top-right"
        gutter={8}
        toastOptions={{
          duration: 4000,
          style: {
            background: 'var(--elevated)',
            color: 'var(--text-primary)',
            border: '1px solid rgba(var(--neutral-rgb),0.08)',
            borderRadius: '10px',
            fontFamily: '"DM Sans", sans-serif',
            fontSize: '14px',
          },
          success: {
            iconTheme: { primary: 'var(--success)', secondary: 'var(--void)' },
          },
          error: {
            iconTheme: { primary: 'var(--danger)', secondary: 'var(--void)' },
          },
        }}
      />
    </BrowserRouter>
  </React.StrictMode>
);
