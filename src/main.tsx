import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const rootElement = document.getElementById('root');

if (rootElement) {
  try {
    createRoot(rootElement).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
    
    // Hide initial loader if it exists
    const loader = document.getElementById('initial-loader');
    if (loader) {
      loader.style.display = 'none';
    }
  } catch (error) {
    console.error('Failed to render app:', error);
    const root = document.getElementById('root');
    if (root) {
      root.innerHTML = `
        <div style="padding: 20px; text-align: center; font-family: sans-serif;">
          <h1>Erro ao carregar aplicativo</h1>
          <p>Ocorreu um erro técnico. Por favor, tente recarregar.</p>
          <button onclick="window.location.reload();" style="padding: 10px 20px; background: #2563eb; color: white; border: none; border-radius: 8px;">
            Recarregar Aplicativo
          </button>
        </div>
      `;
    }
  }
}
