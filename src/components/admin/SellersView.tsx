import React, { useMemo, useState } from 'react';
import { Copy, HandCoins, Link2, Plus } from 'lucide-react';
import type { Reservation } from '../../types';
import { cleanSellerCode } from '../../lib/sellerRef';
import { Card, EmptyState, LoadingBlocks, SegmentedTabs, bogotaToday, fieldClass, fmtCOP, labelClass } from './ui';

export interface Seller { id: number | string; name: string; code: string; active: number }

interface Props {
  sellers: Seller[];
  reservations: Reservation[];
  ready: boolean;
  onCreate: (name: string, code: string) => Promise<boolean>;
  onToggle: (seller: Seller) => void;
  notify: (msg: string, kind?: 'ok' | 'error') => void;
}

/** Comisión de las reservas que no la traen guardada (el servidor usa el mismo valor: SELLER_COMMISSION_PERCENT). */
const COMMISSION = 10;
const NOT_SOLD = ['Cancelada', 'No show'];
/** Mes (AAAA-MM) en que se hizo la reserva, en hora de Colombia. */
const monthOf = (createdAt: string) => {
  const d = new Date(`${String(createdAt).replace(' ', 'T')}Z`);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' }).slice(0, 7);
};
/** Sugiere un código a partir del primer nombre: "Jesús Riaño" → JESUS. */
const suggest = (name: string) => cleanSellerCode((name.trim().split(/\s+/)[0] || '').normalize('NFD').replace(/[\u0300-\u036f]/g, ''));

export const SellersView: React.FC<Props> = ({ sellers, reservations, ready, onCreate, onToggle, notify }) => {
  const [period, setPeriod] = useState<'month' | 'all'>('month');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [codeTouched, setCodeTouched] = useState(false);
  const [busy, setBusy] = useState(false);

  const stats = useMemo(() => {
    const month = bogotaToday().slice(0, 7);
    const map = new Map<string, { count: number; total: number; paid: number; fee: number; feePaid: number }>();
    for (const r of reservations) {
      if (r.seller_id == null || NOT_SOLD.includes(r.status)) continue;
      if (period === 'month' && monthOf(r.created_at) !== month) continue;
      const s = map.get(String(r.seller_id)) || { count: 0, total: 0, paid: 0, fee: 0, feePaid: 0 };
      const pct = (r.seller_percent ?? COMMISSION) / 100;
      s.count += 1; s.total += r.total_amount || 0; s.paid += r.amount_paid || 0;
      s.fee += Math.round((r.total_amount || 0) * pct); s.feePaid += Math.round((r.amount_paid || 0) * pct);
      map.set(String(r.seller_id), s);
    }
    return map;
  }, [reservations, period]);

  if (!ready) return <LoadingBlocks />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const ok = await onCreate(name.trim(), code);
    setBusy(false);
    if (ok) { setName(''); setCode(''); setCodeTouched(false); }
  };

  const copyLink = async (s: Seller) => {
    const link = `${window.location.origin}/?ref=${encodeURIComponent(s.code)}`;
    try { await navigator.clipboard.writeText(link); notify(`Enlace de ${s.name} copiado`); }
    catch { window.prompt('Copia este enlace:', link); }
  };

  const sorted = [...sellers].sort((a, b) => (stats.get(String(b.id))?.total || 0) - (stats.get(String(a.id))?.total || 0) || a.name.localeCompare(b.name));

  return (
    <div className="space-y-6">
      <Card className="p-5 sm:p-6 flex gap-4 items-start bg-emerald-50/60 border-emerald-100">
        <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0"><HandCoins className="w-5 h-5" /></div>
        <div className="text-sm text-slate-700 space-y-1">
          <p className="font-semibold text-slate-900">Así se sabe quién vendió</p>
          <p>Cada vendedor tiene su código. El cliente lo escribe al reservar, o entra por el enlace del vendedor y sale solo. <strong>No da descuento</strong>: solo registra quién hizo la venta. El vendedor gana el <strong>{COMMISSION}% del total de la reserva</strong>. Las canceladas no cuentan.</p>
        </div>
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        <Card className="xl:col-span-3 overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-bold text-slate-900">Vendedores</h3>
            <SegmentedTabs<'month' | 'all'> group="sellers-period" value={period} onChange={setPeriod} tabs={[{ id: 'month', label: 'Este mes' }, { id: 'all', label: 'Todo' }]} />
          </div>
          {sorted.length === 0 ? (
            <EmptyState icon={<HandCoins className="w-7 h-7" />} title="Todavía no hay vendedores" hint="Crea el primero con el formulario." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {sorted.map((s) => {
                const on = Number(s.active) === 1;
                const st = stats.get(String(s.id)) || { count: 0, total: 0, paid: 0, fee: 0, feePaid: 0 };
                return (
                  <li key={s.id} className="px-5 sm:px-6 py-4 space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <p className={`font-bold break-words ${on ? 'text-slate-900' : 'text-slate-500'}`}>{s.name}</p>
                        <p className="text-sm text-slate-600"><span className="font-mono font-bold tracking-wide">{s.code}</span> · {on ? 'Activo' : 'Apagado: no se puede usar'}</p>
                      </div>
                      <button
                        type="button" onClick={() => onToggle(s)} role="switch" aria-checked={on} aria-label={`${on ? 'Apagar' : 'Encender'} el código de ${s.name}`}
                        className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${on ? 'bg-emerald-500' : 'bg-slate-300'}`}
                      >
                        <span className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : ''}`} />
                      </button>
                    </div>
                    <dl className="grid grid-cols-3 gap-3 text-sm">
                      <div><dt className="text-xs text-slate-500">Reservas</dt><dd className="font-bold text-slate-900">{st.count}</dd></div>
                      <div><dt className="text-xs text-slate-500">Vendido</dt><dd className="font-bold text-slate-900">{fmtCOP(st.total)}</dd></div>
                      <div><dt className="text-xs text-slate-500">Ya pagado</dt><dd className="font-bold text-emerald-700">{fmtCOP(st.paid)}</dd></div>
                    </dl>
                    <div className="rounded-2xl bg-emerald-50 border border-emerald-100 px-4 py-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <p className="text-sm font-semibold text-emerald-900">Comisión ({COMMISSION}%): <span className="text-base font-black">{fmtCOP(st.fee)}</span></p>
                      <p className="text-xs text-emerald-900">De lo que ya pagaron los clientes: <strong>{fmtCOP(st.feePaid)}</strong></p>
                    </div>
                    {on && (
                      <button type="button" onClick={() => copyLink(s)} className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-slate-200 text-sm font-semibold text-emerald-800 hover:bg-emerald-50">
                        <Copy className="w-4 h-4" /> Copiar su enlace
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card className="xl:col-span-2 p-5 sm:p-6 h-fit">
          <h3 className="font-bold text-slate-900 flex items-center gap-2"><Plus className="w-5 h-5 text-emerald-600" /> Crear un vendedor</h3>
          <form onSubmit={submit} className="mt-4 space-y-4">
            <div>
              <label className={labelClass} htmlFor="seller-name">Nombre de la persona</label>
              <input id="seller-name" required maxLength={80} value={name} onChange={e => { setName(e.target.value); if (!codeTouched) setCode(suggest(e.target.value)); }} placeholder="Ej. Jesús Riaño" className={fieldClass} autoComplete="off" />
            </div>
            <div>
              <label className={labelClass} htmlFor="seller-code">Código</label>
              <input id="seller-code" required minLength={3} maxLength={20} value={code} onChange={e => { setCodeTouched(true); setCode(cleanSellerCode(e.target.value)); }} placeholder="Ej. JESUS" className={`${fieldClass} font-mono uppercase`} autoComplete="off" />
              <p className="text-xs text-slate-500 mt-1.5 flex items-center gap-1"><Link2 className="w-3.5 h-3.5" /> Letras y números, sin espacios ni tildes.</p>
            </div>
            <button disabled={busy} className="w-full h-12 rounded-2xl bg-emerald-600 text-white font-semibold hover:bg-emerald-700 disabled:opacity-60 egc-press">{busy ? 'Guardando…' : 'Crear vendedor'}</button>
          </form>
        </Card>
      </div>
    </div>
  );
};
