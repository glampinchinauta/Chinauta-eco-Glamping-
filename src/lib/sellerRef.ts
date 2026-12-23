/** Código de vendedor: del enlace /?ref=CODIGO (se recuerda solo mientras la pestaña está abierta) o escrito por el cliente. */
const KEY = 'egc_seller_code';
export const cleanSellerCode = (value: string) => value.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20);

export function captureSellerRef(): void {
  try {
    const code = cleanSellerCode(new URLSearchParams(window.location.search).get('ref') || '');
    if (code) sessionStorage.setItem(KEY, code);
  } catch { /* sin almacenamiento: el cliente puede escribir el código */ }
}
export function savedSellerRef(): string {
  try { return cleanSellerCode(sessionStorage.getItem(KEY) || ''); } catch { return ''; }
}
/** Primer nombre del vendedor si el código existe y está activo; null si no; undefined si no se pudo comprobar. */
export async function checkSellerCode(code: string): Promise<string | null | undefined> {
  try {
    const res = await fetch(`/api/sellers/validate?code=${encodeURIComponent(code)}`);
    if (res.status === 404) return null;
    const data = await res.json();
    return res.ok && data.valid ? String(data.name) : undefined;
  } catch { return undefined; }
}
