import React, { useEffect, useState } from 'react';
import { Wine, Plus, Minus, Pencil, Trash2, AlertTriangle } from 'lucide-react';
import { Card, EmptyState, LoadingBlocks, Modal, fieldClass, labelClass, fmtCOP } from './ui';

interface BarItem {
  id: number | string;
  name: string;
  quantity: number;
  min_quantity: number;
  price: number;
}

type Draft = { id?: BarItem['id']; name: string; quantity: string; min_quantity: string; price: string };

// Lo que hoy anuncia el bar en el sitio: sirve para llenar el nombre con un toque.
const SUGGESTIONS = ['Cerveza', 'Aguardiente', 'Ron', 'Vino', 'Champaña', 'Gaseosa'];
const EMPTY: Draft = { name: '', quantity: '', min_quantity: '', price: '' };

export const BarInventoryView: React.FC<{ notify: (msg: string, kind?: 'ok' | 'error') => void }> = ({ notify }) => {
  const [items, setItems] = useState<BarItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const res = await fetch('/api/bar-inventory');
      const data = await res.json();
      if (!res.ok || !Array.isArray(data)) throw new Error();
      setItems(data);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  };
  useEffect(() => { load(); }, []);

  const send = async (url: string, method: string, body?: object) => {
    setBusy(true);
    try {
      const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'No se pudo guardar.');
      await load();
      return true;
    } catch (err: any) {
      notify(err.message || 'No se pudo guardar.', 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    const body = { name: draft.name, quantity: Number(draft.quantity || 0), min_quantity: Number(draft.min_quantity || 0), price: Number(draft.price || 0) };
    const ok = await send(draft.id === undefined ? '/api/bar-inventory' : `/api/bar-inventory/${draft.id}`, draft.id === undefined ? 'POST' : 'PUT', body);
    if (ok) { setDraft(null); notify('Producto guardado.'); }
  };

  const remove = async (item: BarItem) => {
    if (!window.confirm(`¿Quitar "${item.name}" del inventario?`)) return;
    if (await send(`/api/bar-inventory/${item.id}`, 'DELETE')) notify('Producto quitado.');
  };

  if (failed && !items) {
    return (
      <Card className="p-6 text-center space-y-3">
        <p className="font-semibold text-slate-800">No se pudo cargar el inventario.</p>
        <button onClick={load} className="h-11 px-5 rounded-2xl bg-emerald-600 text-white font-semibold">Reintentar</button>
      </Card>
    );
  }
  if (!items) return <LoadingBlocks />;

  const low = items.filter(i => i.quantity <= i.min_quantity);
  const numberField = (key: 'quantity' | 'min_quantity' | 'price', label: string) => (
    <div>
      <label className={labelClass} htmlFor={`bar-${key}`}>{label}</label>
      <input id={`bar-${key}`} type="number" inputMode="numeric" min={0} step={1} value={draft![key]} placeholder="0"
        onChange={e => setDraft({ ...draft!, [key]: e.target.value })} className={fieldClass} />
    </div>
  );

  return (
    <div className="space-y-6">
      {low.length > 0 && (
        <div className="p-4 sm:p-5 flex gap-3 items-start rounded-3xl bg-amber-50 border border-amber-200" role="status">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <p className="text-sm text-slate-800"><strong>Hay que reponer:</strong> {low.map(i => `${i.name} (${i.quantity})`).join(', ')}</p>
        </div>
      )}

      <Card className="overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <h3 className="font-bold text-slate-900">Productos del bar</h3>
          <button onClick={() => setDraft(EMPTY)} className="h-11 px-4 rounded-2xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 flex items-center gap-2 egc-press">
            <Plus className="w-4 h-4" /> Agregar
          </button>
        </div>
        {items.length === 0 ? (
          <EmptyState icon={<Wine className="w-7 h-7" />} title="Todavía no hay productos" hint="Toque «Agregar» y anote lo que tiene hoy en el bar." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {items.map(item => (
              <li key={item.id} className="px-4 sm:px-6 py-3.5 flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1 basis-40">
                  <p className="font-bold text-slate-900 truncate">{item.name}</p>
                  <p className="text-xs text-slate-500">
                    {item.price > 0 ? `Venta: ${fmtCOP(item.price)} · ` : ''}Avisa con {item.min_quantity} o menos
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button disabled={busy || item.quantity === 0} onClick={() => send(`/api/bar-inventory/${item.id}/move`, 'POST', { delta: -1 })} aria-label={`Restar una unidad de ${item.name}`}
                    className="w-11 h-11 rounded-2xl border border-slate-200 flex items-center justify-center hover:bg-slate-50 disabled:opacity-40"><Minus className="w-5 h-5" /></button>
                  <span className={`w-14 text-center text-xl font-bold ${item.quantity <= item.min_quantity ? 'text-amber-600' : 'text-slate-900'}`}>{item.quantity}</span>
                  <button disabled={busy} onClick={() => send(`/api/bar-inventory/${item.id}/move`, 'POST', { delta: 1 })} aria-label={`Sumar una unidad de ${item.name}`}
                    className="w-11 h-11 rounded-2xl border border-slate-200 flex items-center justify-center hover:bg-slate-50 disabled:opacity-40"><Plus className="w-5 h-5" /></button>
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => setDraft({ id: item.id, name: item.name, quantity: String(item.quantity), min_quantity: String(item.min_quantity), price: String(item.price) })} aria-label={`Editar ${item.name}`}
                    className="w-11 h-11 rounded-2xl text-slate-500 hover:bg-slate-100 flex items-center justify-center"><Pencil className="w-4 h-4" /></button>
                  <button disabled={busy} onClick={() => remove(item)} aria-label={`Quitar ${item.name}`}
                    className="w-11 h-11 rounded-2xl text-slate-500 hover:bg-rose-50 hover:text-rose-600 flex items-center justify-center"><Trash2 className="w-4 h-4" /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {draft && (
        <Modal title={draft.id === undefined ? 'Agregar producto' : 'Editar producto'} onClose={() => setDraft(null)}>
          <form onSubmit={save} className="space-y-4">
            <div>
              <label className={labelClass} htmlFor="bar-name">Producto</label>
              <input id="bar-name" required maxLength={80} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} placeholder="Ej. Cerveza" className={fieldClass} autoComplete="off" />
              {draft.id === undefined && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {SUGGESTIONS.map(s => (
                    <button key={s} type="button" onClick={() => setDraft({ ...draft, name: s })} className="px-3 py-1.5 rounded-full bg-slate-100 text-xs font-semibold text-slate-700 hover:bg-emerald-50">{s}</button>
                  ))}
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              {numberField('quantity', 'Cantidad hoy')}
              {numberField('min_quantity', 'Avisar cuando queden')}
            </div>
            {numberField('price', 'Precio de venta (opcional)')}
            <div className="flex gap-3">
              <button type="button" onClick={() => setDraft(null)} className="flex-1 h-12 rounded-2xl border border-slate-200 font-semibold text-slate-700">Cancelar</button>
              <button disabled={busy} className="flex-1 h-12 rounded-2xl bg-emerald-600 text-white font-semibold disabled:opacity-60">{busy ? 'Guardando…' : 'Guardar'}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
