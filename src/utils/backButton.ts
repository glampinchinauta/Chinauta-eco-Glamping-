import { useEffect, useRef } from 'react';

/**
 * Botón "atrás" del celular dentro de las ventanas emergentes (reserva, mis reservas, etc.).
 *
 * Problema que resuelve: la app es de una sola página; sin esto, el "atrás" del celular
 * saca al visitante del sitio aunque tenga la reserva abierta.
 *
 * Cómo funciona: mientras haya al menos una ventana abierta se deja UNA entrada extra en el
 * historial del navegador (una "guarda"). Cuando el visitante pulsa "atrás", el navegador
 * consume esa guarda (se queda en el sitio) y aquí se decide qué hacer:
 *   - si la ventana puede retroceder un paso (la reserva), retrocede y se vuelve a poner la guarda;
 *   - si no, se cierra la ventana.
 * Cuando la ventana se cierra con sus propios botones, la guarda sobrante se retira sola.
 * Con varias ventanas abiertas, el "atrás" siempre actúa sobre la de arriba.
 */

interface Entry {
  id: number;
  /** Retrocede un paso dentro de la ventana. Devuelve true si lo hizo (la ventana sigue abierta). */
  onBack?: () => boolean | void;
  /** Cierra la ventana. */
  onClose: () => void;
}

const stack: Entry[] = [];
let nextId = 1;
let listening = false;
let guardInHistory = false; // ¿hay ahora una entrada de guarda nuestra en el historial?
let syncQueued = false;
let ignoreNextPop = false; // el próximo "popstate" lo provocamos nosotros al retirar la guarda
let ignoreUntil = 0;

/** Deja el historial en el estado que corresponde: una guarda si hay ventanas abiertas, ninguna si no. */
function sync() {
  syncQueued = false;
  if (stack.length > 0 && !guardInHistory) {
    window.history.pushState({ ecoBackGuard: true }, '');
    guardInHistory = true;
  } else if (stack.length === 0 && guardInHistory) {
    guardInHistory = false;
    ignoreNextPop = true;
    ignoreUntil = Date.now() + 1500;
    window.history.back();
  }
}

// Se difiere un instante para que, si una ventana se cierra y otra se abre en el mismo momento
// (p. ej. de "Mis reservas" a "Voy en camino"), no se retire y se vuelva a poner la guarda.
function scheduleSync() {
  if (syncQueued) return;
  syncQueued = true;
  queueMicrotask(sync);
}

function onPop() {
  if (ignoreNextPop) {
    ignoreNextPop = false;
    if (Date.now() < ignoreUntil) return;
  }
  if (!guardInHistory) return; // el visitante se movió por su cuenta (adelante, etc.): no es nuestra guarda
  guardInHistory = false; // el navegador ya consumió nuestra guarda
  const top = stack[stack.length - 1];
  if (top) {
    const handled = top.onBack?.() === true;
    if (!handled) {
      stack.pop();
      top.onClose();
    }
  }
  scheduleSync();
}

/** Registra una ventana abierta. Devuelve la función que la da de baja. */
export function registerBackHandler(onClose: () => void, onBack?: () => boolean | void): () => void {
  if (typeof window === 'undefined') return () => {};
  if (!listening) {
    window.addEventListener('popstate', onPop);
    listening = true;
  }
  const entry: Entry = { id: nextId++, onBack, onClose };
  stack.push(entry);
  scheduleSync();
  return () => {
    const i = stack.findIndex((e) => e.id === entry.id);
    if (i !== -1) stack.splice(i, 1);
    scheduleSync();
  };
}

/**
 * Úsalo en cada ventana emergente: `active` es "está abierta".
 * `onClose` la cierra; `onBack` (opcional) retrocede un paso y devuelve true si pudo.
 */
export function useBackButton(active: boolean, onClose: () => void, onBack?: () => boolean | void) {
  const closeRef = useRef(onClose);
  const backRef = useRef(onBack);
  closeRef.current = onClose;
  backRef.current = onBack;

  useEffect(() => {
    if (!active) return;
    return registerBackHandler(
      () => closeRef.current(),
      () => backRef.current?.(),
    );
  }, [active]);
}
