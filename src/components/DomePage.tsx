import React, { useEffect, useState } from 'react';
import { CalendarCheck, CheckCircle2, ChevronRight, Users } from 'lucide-react';
import { Dome } from '../types';
import { DEFAULT_DOMES } from '../utils/domeImages';
import { useLanguage } from '../context/LanguageContext';
import { DOME_PAGES } from '../config/seoPages';
import { DomeMediaCard } from './DomeMediaCard';

interface DomePageProps {
  domeId: number;
  onOpenBooking: (domeId?: number) => void;
  onNavigateTab: (tab: string) => (e: React.MouseEvent) => void;
}

/** Página propia de cada domo (/domos/luna-chia…), con el precio y los datos guardados en el panel. */
export const DomePage: React.FC<DomePageProps> = ({ domeId, onOpenBooking, onNavigateTab }) => {
  const { language } = useLanguage();
  const en = language === 'en';
  const base = DEFAULT_DOMES.find((d) => d.id === domeId) as Dome;
  const [dome, setDome] = useState<Dome | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/domes')
      .then((res) => res.json())
      .then((data) => {
        const found = Array.isArray(data) ? data.find((d: any) => Number(d.id) === domeId) : null;
        if (!cancelled) setDome(found ? { ...base, ...found } : base);
      })
      .catch(() => { if (!cancelled) setDome(base); });
    return () => { cancelled = true; };
  }, [domeId]);

  const page = DOME_PAGES.find((p) => p.domeId === domeId)!;
  if (!dome) return <div className="py-24 text-center text-slate-500 text-sm" role="status">{en ? 'Loading…' : 'Cargando…'}</div>;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-10">
      <nav aria-label={en ? 'You are here' : 'Está en'} className="text-sm text-slate-500 flex flex-wrap items-center gap-1">
        <a href="/" onClick={onNavigateTab('home')} className="hover:text-emerald-700 underline underline-offset-2">{en ? 'Home' : 'Inicio'}</a>
        <ChevronRight className="w-4 h-4" aria-hidden />
        <span className="text-slate-700">{dome.name}</span>
      </nav>

      <div className="grid gap-8 lg:grid-cols-2 lg:gap-12 items-start">
        <div className="rounded-3xl overflow-hidden shadow-xl">
          <DomeMediaCard key={dome.id} dome={dome} className="h-[26rem] sm:h-[34rem]" onOpenBooking={() => onOpenBooking(dome.id)} />
        </div>
        <div className="space-y-6">
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
            {en ? `${dome.name}: dome with private jacuzzi in Chinauta` : page.heading}
          </h1>
          <p className="text-slate-600 text-base leading-relaxed">{dome.description}</p>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <p className="text-3xl font-black text-emerald-700">
              ${dome.price_per_night?.toLocaleString('es-CO')}{' '}
              <span className="text-sm font-semibold text-slate-500">COP / {en ? 'night' : 'noche'}</span>
            </p>
            <p className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700">
              <Users className="w-4 h-4 text-emerald-700" aria-hidden /> {dome.capacity} {en ? 'guests' : 'personas'}
            </p>
          </div>
          <button type="button" onClick={() => onOpenBooking(dome.id)}
            className="inline-flex w-full sm:w-auto items-center justify-center gap-2 min-h-12 px-7 rounded-2xl font-bold text-white bg-emerald-700 hover:bg-emerald-800 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2">
            <CalendarCheck className="w-5 h-5" aria-hidden /> {en ? 'Book this dome' : 'Reservar este domo'}
          </button>
          <div>
            <h2 className="text-lg font-bold text-slate-900 mb-3">{en ? 'What you get' : 'Qué tiene este domo'}</h2>
            <ul className="space-y-2 text-slate-700 text-sm sm:text-base">
              {dome.features.split(/,(?![^(]*\))/).map((feature) => (
                <li key={feature} className="flex items-start gap-2">
                  <CheckCircle2 className="w-5 h-5 mt-0.5 shrink-0 text-emerald-700" aria-hidden /> <span>{feature.trim()}</span>
                </li>
              ))}
            </ul>
          </div>
          <p className="text-sm text-slate-600">{en ? 'Check-in from 3:00 PM, check-out until 11:00 AM.' : 'Entrada desde las 3:00 p. m. y salida hasta las 11:00 a. m.'}</p>
        </div>
      </div>

      <div className="border-t border-slate-200 pt-8">
        <h2 className="text-xl font-bold text-slate-900 mb-4">{en ? 'See the other domes' : 'Conozca los otros domos'}</h2>
        <ul className="flex flex-wrap gap-3">
          {DOME_PAGES.filter((p) => p.domeId !== domeId).map((p) => (
            <li key={p.path}>
              <a href={p.path} onClick={onNavigateTab(p.tab)} className="inline-flex items-center min-h-11 px-4 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 hover:border-emerald-600 hover:text-emerald-800">{p.name}</a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};
