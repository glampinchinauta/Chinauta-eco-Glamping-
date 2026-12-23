import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { auth } from './lib/firebase';
import { captureSellerRef } from './lib/sellerRef';

captureSellerRef(); // enlace de un vendedor: /?ref=CODIGO

// Send the signed-in admin's Firebase token with every /api request so the server can verify it.
const originalFetch = window.fetch.bind(window);
window.fetch = async (input: RequestInfo | URL, init: RequestInit = {}) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url;
  if (url.includes('/api/') && auth.currentUser) {
    try {
      const token = await auth.currentUser.getIdToken();
      init = { ...init, headers: { ...(init.headers as Record<string, string> || {}), Authorization: `Bearer ${token}` } };
    } catch {
      // If the token cannot be read, the request goes without it and the server decides.
    }
  }
  return originalFetch(input, init);
};

const root = document.getElementById('root')!;
const start = () => createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// La imagen de portada que viene en index.html se alcanza a pintar antes de armar la página (espera máxima: 0,6 s).
const cover = root.querySelector<HTMLImageElement>('.portada-previa img');
let started = false;
const startOnce = () => { if (!started) { started = true; start(); } };
if (cover) {
  cover.decode().catch(() => {}).then(() => requestAnimationFrame(() => setTimeout(startOnce, 0)));
  window.setTimeout(startOnce, 600);
} else startOnce();
