import type { User } from 'firebase/auth';
import type { AdminUser } from '../types';

/** Convierte la respuesta de /api/auth/me en el usuario del panel. */
export function toAdminUser(me: { email?: string; name?: string; role?: string }, user: User): AdminUser {
  const email = String(me.email || user.email || '').toLowerCase();
  return {
    id: 1,
    username: email.split('@')[0] || 'admin',
    full_name: user.displayName || me.name || 'Administrador Eco Glamping',
    email,
    role: me.role === 'RECEPCION' ? 'RECEPCION' : 'SUPERADMIN',
    status: 'Activo'
  };
}
