import { useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth } from './firebase';

// Same rule as the server (ADMIN_EMAILS): a verified Google account on the admin list.
// The UI uses this only to show or hide controls. The server checks every request again.
const ADMIN_EMAIL = String(import.meta.env.VITE_ADMIN_EMAIL || 'ecoglampingventas@gmail.com').toLowerCase();

export function isAdminUser(user: User | null | undefined): boolean {
  return !!user && user.emailVerified === true && !!user.email &&
    (user.email.toLowerCase() === ADMIN_EMAIL || user.email.toLowerCase() === 'ecoglampingventas@gmail.com');
}

// ---------- Edit mode ----------
// The public site never shows upload/delete buttons, not even to the administrator, unless they
// turn on "Modo edición" from the admin panel. It is remembered on that device until turned off.
const EDIT_KEY = 'egc-site-edit-mode';
const EDIT_EVENT = 'egc-site-edit-mode';

export function isSiteEditMode(): boolean {
  try { return localStorage.getItem(EDIT_KEY) === '1'; } catch { return false; }
}

export function setSiteEditMode(on: boolean): void {
  try {
    if (on) localStorage.setItem(EDIT_KEY, '1');
    else localStorage.removeItem(EDIT_KEY);
  } catch {
    // Private browsing without storage: the mode just does not persist
  }
  window.dispatchEvent(new Event(EDIT_EVENT));
}

/** True only for a signed-in administrator, whatever the edit mode (used for the edit-mode bar). */
export function useIsAdminAccount(): boolean {
  const [isAdmin, setIsAdmin] = useState(() => isAdminUser(auth.currentUser));
  useEffect(() => onAuthStateChanged(auth, (user) => setIsAdmin(isAdminUser(user))), []);
  return isAdmin;
}

export function useSiteEditMode(): boolean {
  const [on, setOn] = useState(isSiteEditMode);
  useEffect(() => {
    const sync = () => setOn(isSiteEditMode());
    window.addEventListener(EDIT_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener(EDIT_EVENT, sync); window.removeEventListener('storage', sync); };
  }, []);
  return on;
}

/** Show the site's upload/delete controls: a signed-in administrator who turned on edit mode. */
export function useIsAdmin(): boolean {
  const isAdmin = useIsAdminAccount();
  const editMode = useSiteEditMode();
  return isAdmin && editMode;
}
