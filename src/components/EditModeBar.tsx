import React from 'react';
import { Pencil, X } from 'lucide-react';
import { setSiteEditMode, useIsAdminAccount, useSiteEditMode } from '../lib/useIsAdmin';

// Small bar shown only to the administrator while "Modo edición" is on, so they always know the
// upload/delete buttons are visible and can turn them off. Customers never see it.
export const EditModeBar: React.FC = () => {
  const isAdmin = useIsAdminAccount();
  const editMode = useSiteEditMode();
  if (!isAdmin || !editMode) return null;
  return (
    <div className="fixed top-2 left-1/2 -translate-x-1/2 z-[70] flex items-center gap-2 pl-3 pr-1.5 py-1.5 rounded-full bg-amber-400 text-slate-950 shadow-xl text-xs sm:text-sm font-bold" role="status">
      <Pencil className="w-4 h-4" />
      <span>Modo edición: solo tú ves los botones de subir y borrar</span>
      <button
        type="button"
        onClick={() => setSiteEditMode(false)}
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-950 text-white hover:bg-slate-800"
      >
        <X className="w-3.5 h-3.5" /> Terminar
      </button>
    </div>
  );
};
