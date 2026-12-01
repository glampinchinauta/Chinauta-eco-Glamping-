import React, { useEffect, useRef, useState } from 'react';
import { Clock, Heart, Sparkles, UploadCloud, Trash2, X, ChevronLeft, ChevronRight, Users, ImageOff } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useIsAdmin } from '../lib/useIsAdmin';
import { MASSAGE_PRICES, MASSAGE_THERAPIST_LABELS } from '../config/business';
import { Portal } from './Portal';

export interface MassagePhoto { id: number; url: string; caption?: string }

/** Massage photos uploaded by the administrator (also used in the booking's massage step). */
export function useMassagePhotos() {
  const [photos, setPhotos] = useState<MassagePhoto[]>([]);
  const [loaded, setLoaded] = useState(false);
  const reload = async () => {
    try {
      const res = await fetch('/api/massage-photos');
      const data = await res.json();
      if (Array.isArray(data)) setPhotos(data);
    } catch {
      // Sin conexión: la página se muestra sin fotos
    } finally {
      setLoaded(true);
    }
  };
  useEffect(() => { reload(); }, []);
  return { photos, loaded, reload };
}

const readAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

interface Props { onOpenBooking: () => void }

// Afiche oficial "Spa en tu domo" (public/assets/images). Para cambiarlo, reemplaza ese archivo.
const FLYER = '/assets/images/masajes-spa-en-tu-domo.webp';

export const MassagesSection: React.FC<Props> = ({ onOpenBooking }) => {
  const { language } = useLanguage();
  const en = language === 'en';
  const canEdit = useIsAdmin(); // only a signed-in administrator can add or remove photos
  const { photos, loaded, reload } = useMassagePhotos();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [view, setView] = useState<number | null>(null);
  const [showFlyer, setShowFlyer] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    setMsg(null);
    let ok = 0;
    let failed = 0;
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) { failed++; continue; }
      try {
        const mediaData = await readAsDataUrl(file);
        const up = await fetch('/api/upload-media', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filename: file.name, mediaData, type: 'image' }),
        });
        const upData = await up.json().catch(() => ({}));
        if (!up.ok || !upData.url) throw new Error(upData.error || 'upload');
        const save = await fetch('/api/massage-photos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: upData.url }),
        });
        const saveData = await save.json().catch(() => ({}));
        if (!save.ok || !saveData.success) throw new Error(saveData.error || 'save');
        ok++;
      } catch {
        failed++;
      }
    }
    await reload();
    setBusy(false);
    setMsg(failed === 0 ? `${ok} foto(s) guardada(s).` : `${ok} guardada(s), ${failed} no se pudieron subir.`);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('¿Quitar esta foto de masajes?')) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/massage-photos/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error();
      await reload();
    } catch {
      setMsg('No se pudo quitar la foto.');
    } finally {
      setBusy(false);
    }
  };

  const price = MASSAGE_PRICES.pareja.toLocaleString('es-CO');
  const therapists = Object.values(MASSAGE_THERAPIST_LABELS).map(l => (en ? l.en : l.es));

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-10">
      {/* Header */}
      <div className="text-center max-w-3xl mx-auto space-y-3">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-100 text-rose-800 text-xs font-bold uppercase tracking-wider">
          <Heart className="w-4 h-4" />
          <span>{en ? 'Relax' : 'Relajación'}</span>
        </div>
        <h2 className="text-3xl sm:text-4xl font-bold text-slate-900">{en ? 'Massages' : 'Masajes'}</h2>
        <p className="text-slate-600 text-base">
          {en
            ? 'A professional relaxation massage for two, in the comfort of your dome.'
            : 'Un masaje profesional de relajación para dos, en la comodidad de tu domo.'}
        </p>
      </div>

      {/* Flyer "Spa en tu domo" (fixed image; tap to see it full screen) */}
      <button
        type="button"
        onClick={() => setShowFlyer(true)}
        className="block w-full max-w-xl mx-auto rounded-3xl overflow-hidden shadow-xl border border-slate-200 bg-white"
        aria-label={en ? 'See the spa flyer full screen' : 'Ver el afiche del spa en pantalla completa'}
      >
        <img
          src={FLYER}
          alt={en
            ? 'Spa in your dome: couples massage $280,000. Includes massage, spa decoration, music therapy, hot stones, aromatherapy, candles and incense, essential oils and a bottle of wine.'
            : 'Spa en tu domo: masajes $280.000 por pareja. Incluye masaje, decoración spa, musicoterapia, piedras geotermales, aromaterapia, velas e incienso, aceites esenciales y botella de vino.'}
          width={1200}
          height={1312}
          loading="eager"
          className="w-full h-auto"
        />
      </button>

      {/* Menu card */}
      <div className="max-w-3xl mx-auto bg-white rounded-3xl border border-rose-100 shadow-lg overflow-hidden">
        <div className="p-6 sm:p-8 grid gap-6 sm:grid-cols-[1fr_auto] sm:items-center">
          <div className="space-y-3">
            <h3 className="text-xl sm:text-2xl font-bold text-slate-900">{en ? 'Couples relaxation massage' : 'Masaje de relajación en pareja'}</h3>
            <div className="flex flex-wrap gap-2 text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700"><Clock className="w-3.5 h-3.5" /> 60 min</span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700"><Users className="w-3.5 h-3.5" /> {en ? '2 people' : '2 personas'}</span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700"><Sparkles className="w-3.5 h-3.5" /> {en ? 'In your dome' : 'En tu domo'}</span>
            </div>
            <p className="text-sm text-slate-600">
              {en ? 'Choose your therapist: ' : 'Elige tu masajista: '}
              <span className="font-semibold text-slate-800">{therapists.join(' · ')}</span>
            </p>
          </div>
          <div className="sm:text-right space-y-3">
            <p className="text-3xl font-black text-rose-700">${price}</p>
            <p className="text-xs text-slate-500 -mt-2">{en ? 'COP for both' : 'COP por los dos'}</p>
            <button
              type="button"
              onClick={onOpenBooking}
              className="w-full sm:w-auto px-6 py-3 rounded-xl bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-700 hover:to-pink-700 text-white text-sm font-bold shadow-md"
            >
              {en ? 'Book with massage' : 'Reservar con masaje'}
            </button>
          </div>
        </div>
        <p className="px-6 sm:px-8 py-3 bg-rose-50 text-xs text-rose-900 border-t border-rose-100">
          {en
            ? 'Add it in the "Massages" step when you book your stay.'
            : 'Agrégalo en el paso "Masajes" cuando reserves tu estadía.'}
        </p>
      </div>

      {/* Admin tools */}
      {canEdit && (
        <div className="max-w-3xl mx-auto flex flex-wrap items-center gap-3 p-4 rounded-2xl border border-dashed border-emerald-300 bg-emerald-50/60">
          <input ref={inputRef} type="file" accept="image/*" multiple className="hidden" onChange={e => handleFiles(e.target.files)} />
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 inline-flex items-center gap-2"
          >
            <UploadCloud className="w-4 h-4" />
            <span>{busy ? 'Procesando…' : 'Subir fotos de masajes'}</span>
          </button>
          <span className="text-xs text-emerald-900">Solo tú ves este botón. Puedes elegir varias fotos a la vez.</span>
          {msg && <span className="text-sm font-medium text-slate-700 w-full">{msg}</span>}
        </div>
      )}

      {/* Photos */}
      {photos.length > 0 ? (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
          {photos.map((p, i) => (
            <div key={p.id} className="relative group aspect-[4/3] rounded-2xl overflow-hidden border border-slate-200 shadow-sm bg-slate-100">
              <button type="button" onClick={() => setView(i)} className="w-full h-full" aria-label={en ? `View photo ${i + 1}` : `Ver foto ${i + 1}`}>
                <img src={p.url} alt={en ? `Massage photo ${i + 1}` : `Foto de masajes ${i + 1}`} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
              </button>
              {canEdit && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDelete(p.id)}
                  className="absolute top-2 right-2 p-2 rounded-full bg-slate-900/80 text-white hover:bg-rose-600"
                  aria-label="Quitar foto"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      ) : loaded && canEdit ? (
        <div className="max-w-3xl mx-auto flex flex-col items-center gap-2 py-10 rounded-2xl border border-slate-200 bg-white text-slate-500">
          <ImageOff className="w-8 h-8" />
          <p className="text-sm">Todavía no hay fotos de masajes. Súbelas con el botón de arriba.</p>
        </div>
      ) : null}

      {/* Full-screen flyer */}
      {showFlyer && (
        <Portal>
          <div className="fixed inset-0 z-[90] bg-slate-950/95 flex items-center justify-center p-4" onClick={() => setShowFlyer(false)} role="dialog" aria-modal="true">
            <button type="button" onClick={() => setShowFlyer(false)} className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20" aria-label={en ? 'Close' : 'Cerrar'}>
              <X className="w-6 h-6" />
            </button>
            <img src={FLYER} alt="" onClick={e => e.stopPropagation()} className="max-h-[calc(100dvh-2rem)] max-w-full rounded-xl object-contain" />
          </div>
        </Portal>
      )}

      {/* Full-screen viewer */}
      {view !== null && photos[view] && (
        <Portal>
          <div className="fixed inset-0 z-[90] bg-slate-950/95 flex items-center justify-center p-4" onClick={() => setView(null)} role="dialog" aria-modal="true">
            <button type="button" onClick={() => setView(null)} className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20" aria-label={en ? 'Close' : 'Cerrar'}>
              <X className="w-6 h-6" />
            </button>
            {photos.length > 1 && (
              <>
                <button type="button" onClick={e => { e.stopPropagation(); setView((view - 1 + photos.length) % photos.length); }} className="absolute left-3 p-3 rounded-full bg-white/10 text-white hover:bg-white/25" aria-label={en ? 'Previous' : 'Anterior'}>
                  <ChevronLeft className="w-6 h-6" />
                </button>
                <button type="button" onClick={e => { e.stopPropagation(); setView((view + 1) % photos.length); }} className="absolute right-3 p-3 rounded-full bg-white/10 text-white hover:bg-white/25" aria-label={en ? 'Next' : 'Siguiente'}>
                  <ChevronRight className="w-6 h-6" />
                </button>
              </>
            )}
            <img src={photos[view].url} alt="" onClick={e => e.stopPropagation()} className="max-h-[calc(100dvh-2rem)] max-w-full rounded-xl object-contain" />
          </div>
        </Portal>
      )}
    </section>
  );
};
