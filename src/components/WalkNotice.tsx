import React from 'react';
import { Footprints } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

// Aviso corto de la caminata de llegada. Un huésped comentó que nadie le explicó que había que caminar,
// por eso sale en la reserva (paso 1 y antes de confirmar), en el inicio y en preguntas frecuentes.
export const WALK_TEXT_ES = 'Llegas caminando 10–15 min por un sendero ecológico en buen estado. Los domos están separados 100–150 m entre sí para tu privacidad.';
export const WALK_TEXT_EN = 'You reach your dome on a 10–15 min walk along a well-kept eco trail. Domes are 100–150 m apart for your privacy.';

export const WalkNotice: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { language } = useLanguage();
  const en = language === 'en';
  return (
    <div className={`flex items-start gap-3 p-3.5 rounded-2xl bg-sky-50 border border-sky-200 text-sky-950 ${className}`} role="note">
      <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
        <Footprints className="w-5 h-5" />
      </div>
      <div className="text-sm leading-snug">
        <p className="font-bold">{en ? 'Short walk on arrival' : 'Caminata corta al llegar'}</p>
        <p className="text-sky-900/90 mt-0.5">{en ? WALK_TEXT_EN : WALK_TEXT_ES}</p>
      </div>
    </div>
  );
};
