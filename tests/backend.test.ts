// Pruebas del servidor completo (rutas + datos) con la base en memoria y tokens firmados localmente.
// Ejecutar con: npx tsx tests/backend.test.ts
import assert from "node:assert/strict";
import crypto from "crypto";
import http from "http";
import { createApp, fixDomeDescription, fixDomeFeatures, FIRE_PIT_FEATURE, MINIBAR_FEATURE } from "../api/app";
import { FirestoreStore, MemoryStore } from "../api/store";
import { FakeFirestore } from "./fake-firestore";
import { FakeUploader } from "../api/uploads";
import { googleEta } from "../api/trips";
import { isColombianHoliday, getColombiaHolidays } from "../api/holidays";
import { getColombiaHolidays as siteHolidays } from "../src/utils/colombiaHolidays";
import { DEFAULT_MENU_ITEMS } from "../src/data/defaultMenu";

const PROJECT = "proyecto-prueba";
const ADMIN = "admin@test.invalid";
const SUBADMIN = "recepcion@test.invalid";
const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const publicPem = publicKey.export({ type: "spki", format: "pem" }).toString();
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");

function token(email: string, verified = true): string {
  const t = Math.floor(Date.now() / 1000);
  const unsigned = `${b64({ alg: "RS256", kid: "k1" })}.${b64({
    aud: PROJECT, iss: `https://securetoken.google.com/${PROJECT}`, sub: "uid-" + email, iat: t, exp: t + 3600, email, email_verified: verified,
  })}`;
  return `${unsigned}.${crypto.createSign("RSA-SHA256").update(unsigned).sign(privateKey).toString("base64url")}`;
}

// STORE=firestore ejecuta las mismas pruebas sobre FirestoreStore con un Firestore falso (con sus reglas de lecturas y escrituras).
const useFirestore = process.env.STORE === "firestore";
const store = useFirestore ? new FirestoreStore(new FakeFirestore() as any) : new MemoryStore();
const uploader = new FakeUploader();
const app = createApp({
  store, uploader,
  env: { FIREBASE_PROJECT_ID: PROJECT, ADMIN_EMAILS: ADMIN, SUBADMIN_EMAILS: SUBADMIN, RATE_LIMIT_SCALE: "1000" } as NodeJS.ProcessEnv,
  getCert: async (kid) => (kid === "k1" ? publicPem : undefined),
});

let base = "";
async function call(method: string, path: string, opts: { body?: any; auth?: string; raw?: string; type?: string } = {}) {
  const headers: Record<string, string> = {};
  if (opts.auth) headers.Authorization = `Bearer ${opts.auth}`;
  let body: string | undefined;
  if (opts.raw !== undefined) { body = opts.raw; headers["Content-Type"] = opts.type || "application/json"; }
  else if (opts.body !== undefined) { body = JSON.stringify(opts.body); headers["Content-Type"] = "application/json"; }
  const res = await fetch(base + path, { method, headers, body: method === "GET" || method === "HEAD" ? undefined : body });
  const text = await res.text();
  let data: any = null;
  try { data = JSON.parse(text); } catch { /* no es JSON */ }
  return { status: res.status, data, text, type: res.headers.get("content-type") || "" };
}
const admin = () => token(ADMIN);

// Fechas: el siguiente día de la semana (0 = domingo ... 6 = sábado) al menos `min` días en el futuro.
function nextDay(dow: number, min: number, extraWeeks = 0): string {
  const d = new Date(Date.now() + min * 86400000);
  while (d.getUTCDay() !== dow) d.setUTCDate(d.getUTCDate() + 1);
  d.setUTCDate(d.getUTCDate() + 7 * extraWeeks);
  return d.toISOString().slice(0, 10);
}
const plus = (date: string, days: number) => new Date(new Date(`${date}T00:00:00Z`).getTime() + days * 86400000).toISOString().slice(0, 10);
/** Like nextDay, but skips Colombian holidays (a holiday counts as weekend). */
function workday(dow: number, min: number): string {
  let d = nextDay(dow, min);
  while (isColombianHoliday(d)) d = plus(d, 7);
  return d;
}
/** The first holiday Monday at least 30 days ahead. */
function holidayMonday(): string {
  let d = nextDay(1, 30);
  while (!isColombianHoliday(d)) d = plus(d, 7);
  return d;
}

const consent = { terms: true, age: true, marketing: false };
const guest = (n: number) => ({ name: `Huésped ${n}`, email: `huesped${n}@test.invalid`, phone: `300000${String(n).padStart(4, "0")}` });
const book = (dome: number, inDate: string, outDate: string, extra: Record<string, any> = {}, n = Math.floor(Math.random() * 1e6)) =>
  call("POST", "/api/reservations", { body: { dome_id: dome, check_in: inDate, check_out: outDate, guests: 2, consent, customer: guest(n), ...extra } });

const cases: [string, () => Promise<void>][] = [];
const test = (name: string, fn: () => Promise<void>) => cases.push([name, fn]);

// ---------------------------------------------------------------- datos iniciales y permisos
test("la primera vez se cargan 6 domos con los precios pedidos y sus fotos", async () => {
  const r = await call("GET", "/api/domes");
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.map((d: any) => d.price_per_night), [350000, 400000, 400000, 420000, 450000, 450000]);
  assert.deepEqual(r.data.map((d: any) => d.code), ["DOMO-01", "DOMO-02", "DOMO-03", "DOMO-04", "DOMO-05", "DOMO-06"]);
  assert.ok(Array.isArray(r.data[0].images) && r.data[0].images.length > 0);
});
test("el menú trae trucha $60.000, carnes $50.000 y combo $40.000 con lo incluido", async () => {
  const r = await call("GET", "/api/menu");
  assert.equal(r.status, 200);
  const byTitle = (re: RegExp) => r.data.find((m: any) => re.test(m.title));
  const trucha = byTitle(/^Trucha/), carnes = byTitle(/^Carnes/), combo = byTitle(/^Combo/);
  assert.equal(trucha.price, 60000);
  assert.equal(carnes.price, 50000);
  assert.equal(combo.price, 40000);
  assert.deepEqual(JSON.parse(trucha.sides), ["Papas fritas", "Ensalada"]);
  assert.equal(trucha.beverage, "Jugo natural");
  assert.equal(combo.beverage, "Gaseosa");
  assert.ok(JSON.parse(carnes.preparations).includes("Asada a la parrilla"));
});
test("la galería está cargada y las rutas públicas no piden sesión", async () => {
  assert.equal((await call("GET", "/api/gallery")).data.length, 12);
  for (const p of ["/api/testimonials", "/api/location-photos", "/api/availability?checkIn=2030-01-01&checkOut=2030-01-02"]) {
    assert.equal((await call("GET", p)).status, 200, p);
  }
});
test("las rutas de administración exigen un administrador", async () => {
  for (const [m, p] of [["GET", "/api/reservations"], ["GET", "/api/customers"], ["GET", "/api/payments"], ["GET", "/api/settings"], ["GET", "/api/users"], ["GET", "/api/audit"], ["POST", "/api/domes"], ["POST", "/api/menu"], ["POST", "/api/upload-image"], ["PUT", "/api/settings"]]) {
    const r = await call(m, p, { body: {} });
    assert.equal(r.status, 401, `${m} ${p}`);
    assert.ok(r.type.includes("application/json"));
  }
  // una cuenta de cliente (no administradora) tampoco entra
  assert.equal((await call("GET", "/api/reservations", { auth: token("cliente@test.invalid") })).status, 401);
  assert.equal((await call("GET", "/api/reservations", { auth: admin() })).status, 200);
  assert.equal((await call("GET", "/api/reservations", { auth: token(ADMIN, false) })).status, 401);
});
test("los ajustes iniciales usan el WhatsApp real", async () => {
  const r = await call("GET", "/api/settings", { auth: admin() });
  assert.equal(r.data.whatsapp, "+57 324 296 9426");
});

// ---------------------------------------------------------------- reservas y precios
test("domo 5 un sábado con trucha, carne y 2 combos (platos 1, 2 y 5) = $640.000", async () => {
  const sat = nextDay(6, 100);
  const r = await book(5, sat, plus(sat, 1), { food_items: [{ id: 1, qty: 1 }, { id: 2, qty: 1 }, { id: 5, qty: 2 }] });
  assert.equal(r.status, 200, r.text);
  assert.match(r.data.reservation_code, /^EGC-\d{4,6}$/);
  const list = await call("GET", "/api/reservations", { auth: admin() });
  const mine = list.data.find((x: any) => x.reservation_code === r.data.reservation_code);
  assert.equal(mine.total_amount, 640000);
  assert.equal(mine.amount_pending, 640000);
  assert.equal(mine.status, "Pendiente");
  assert.equal(mine.dome_name, "Domo Chiminichagua");
  assert.ok(mine.terms_accepted_at && mine.terms_version);
});
test("los 6 domos cobran su precio por noche", async () => {
  const expected = [350000, 400000, 400000, 420000, 450000, 450000];
  for (let i = 0; i < 6; i++) {
    const sat = nextDay(6, 130, i); // un sábado distinto para cada domo
    const r = await book(i + 1, sat, plus(sat, 1));
    assert.equal(r.status, 200, r.text);
    const rows = (await call("GET", "/api/reservations", { auth: admin() })).data;
    assert.equal(rows.find((x: any) => x.reservation_code === r.data.reservation_code).total_amount, expected[i], `domo ${i + 1}`);
  }
});
test("dos noches cobran el doble y de lunes a jueves hay 10% de descuento", async () => {
  const sat = nextDay(6, 200);
  const two = await book(6, sat, plus(sat, 2));
  const mon = nextDay(1, 220);
  const weekday = await book(1, mon, plus(mon, 1));
  const rows = (await call("GET", "/api/reservations", { auth: admin() })).data;
  assert.equal(rows.find((x: any) => x.reservation_code === two.data.reservation_code).total_amount, 900000);
  const w = rows.find((x: any) => x.reservation_code === weekday.data.reservation_code);
  assert.equal(w.total_amount, 315000);
  assert.match(w.notes, /Descuento 10%/);
});
test("los códigos promocionales se crean, validan y suman su porcentaje al 10% de entre semana", async () => {
  const create = await call("POST", "/api/promo-codes", { auth: admin(), body: { code: "amigo15", percent: 15 } });
  assert.equal(create.status, 200);
  assert.equal((await call("POST", "/api/promo-codes", { auth: admin(), body: { code: "AMIGO15", percent: 15 } })).status, 409, "duplicado");
  assert.equal((await call("POST", "/api/promo-codes", { auth: admin(), body: { code: "X", percent: 7 } })).status, 400, "porcentaje no permitido");
  assert.equal((await call("POST", "/api/promo-codes", { auth: admin(), body: { code: "VEINTE", percent: 20 } })).status, 400, "solo 5, 10 o 15");
  assert.deepEqual((await call("GET", "/api/promo-codes/validate?code=AMIGO15")).data, { valid: true, code: "AMIGO15", percent: 15 });
  assert.equal((await call("GET", "/api/promo-codes/validate?code=NOEXISTE")).status, 404);
  const sat = nextDay(6, 250);
  const r = await book(2, sat, plus(sat, 1), { promo_code: "amigo15" });
  const rows = (await call("GET", "/api/reservations", { auth: admin() })).data;
  assert.equal(rows.find((x: any) => x.reservation_code === r.data.reservation_code).total_amount, 340000);
  const mon = workday(1, 260);
  const r2 = await book(2, mon, plus(mon, 1), { promo_code: "AMIGO15" }); // lunes: 10% + código 15% = 25%
  assert.equal((await call("GET", "/api/reservations", { auth: admin() })).data.find((x: any) => x.reservation_code === r2.data.reservation_code).total_amount, 300000);
  assert.match(r2.data.summary, /Descuento 25% \(10% entre semana \+ 15% código AMIGO15\): -\$100\.000/);
  // Lunes festivo: cuenta como fin de semana, solo aplica el código
  const r3 = await book(2, holidayMonday(), plus(holidayMonday(), 1), { promo_code: "AMIGO15" });
  assert.equal(r3.status, 200, r3.text);
  assert.equal((await call("GET", "/api/reservations", { auth: admin() })).data.find((x: any) => x.reservation_code === r3.data.reservation_code).total_amount, 340000);
  // desactivar el código
  const id = (await call("GET", "/api/promo-codes", { auth: admin() })).data[0].id;
  assert.equal((await call("PUT", `/api/promo-codes/${id}`, { auth: admin(), body: { code: "AMIGO15", percent: 15, active: 0 } })).status, 200);
  assert.equal((await call("GET", "/api/promo-codes/validate?code=AMIGO15")).status, 404);
});
test("vendedores: el código registra quién vendió, no cambia el precio y no frena la reserva", async () => {
  assert.equal((await call("GET", "/api/sellers")).status, 401, "la lista es solo del equipo");
  assert.equal((await call("POST", "/api/sellers", { body: { name: "X", code: "XXX" } })).status, 401);
  assert.equal((await call("POST", "/api/sellers", { auth: token(SUBADMIN), body: { name: "X", code: "XXX" } })).status, 403, "recepción no crea");
  assert.equal((await call("POST", "/api/sellers", { auth: admin(), body: { name: "Ana", code: "a b" } })).status, 400);
  assert.equal((await call("POST", "/api/sellers", { auth: admin(), body: { name: "", code: "ANA" } })).status, 400);
  const made = await call("POST", "/api/sellers", { auth: admin(), body: { name: "Vendedor Prueba", code: "vende1" } });
  assert.equal(made.status, 200, made.text);
  assert.equal((await call("POST", "/api/sellers", { auth: admin(), body: { name: "Otro", code: "VENDE1" } })).status, 409);
  assert.deepEqual((await call("GET", "/api/sellers/validate?code=vende1")).data, { valid: true, code: "VENDE1", name: "Vendedor" });
  assert.equal((await call("GET", "/api/sellers/validate?code=NADIE")).status, 404);
  const find = async (code: string) => (await call("GET", "/api/reservations", { auth: admin() })).data.find((x: any) => x.reservation_code === code);
  const sat = nextDay(6, 400);
  const ok = await book(3, sat, plus(sat, 1), { seller_code: " vende1 " });
  const sold = await find(ok.data.reservation_code);
  assert.equal(sold.total_amount, 400000, "sin descuento");
  assert.deepEqual([String(sold.seller_id), sold.seller_code, sold.seller_name], [String(made.data.id), "VENDE1", "Vendedor Prueba"]);
  assert.equal(sold.seller_percent, 10, "comisión del 10%");
  assert.doesNotMatch(ok.data.summary, /omisi/, "el cliente no ve la comisión");
  assert.match(ok.data.summary, /Vendedor: Vendedor Prueba \(VENDE1\)/);
  const typo = await book(3, plus(sat, 7), plus(sat, 8), { seller_code: "VENDE9" });
  assert.equal(typo.status, 200, typo.text);
  const t = await find(typo.data.reservation_code);
  assert.deepEqual([t.seller_id, t.seller_code, t.seller_name, t.seller_percent], [null, "VENDE9", "", 0]);
  const none = await book(3, plus(sat, 14), plus(sat, 15));
  assert.equal((await find(none.data.reservation_code)).seller_code, "");
  assert.equal((await call("PUT", `/api/sellers/${made.data.id}`, { auth: admin(), body: { active: 0 } })).status, 200);
  assert.equal((await call("GET", "/api/sellers/validate?code=VENDE1")).status, 404);
  assert.equal((await find(ok.data.reservation_code)).seller_name, "Vendedor Prueba", "la venta anterior se conserva");
});
test("validaciones: sin aceptar términos, fechas, capacidad y domo inexistente", async () => {
  const sat = nextDay(6, 300);
  assert.equal((await call("POST", "/api/reservations", { body: { dome_id: 1, check_in: sat, check_out: plus(sat, 1), customer: guest(1) } })).status, 400);
  assert.equal((await book(1, "2030-1-1", "2030-1-2")).status, 400);
  assert.equal((await book(1, sat, sat)).status, 400);
  assert.equal((await book(1, sat, plus(sat, 1), { guests: 9 })).status, 400);
  assert.equal((await book(99, sat, plus(sat, 1))).status, 400);
  assert.equal((await call("POST", "/api/reservations", { body: {} })).status, 400);
});
test("máximo de personas: todos reciben 3 por defecto y el administrador puede subir a 4", async () => {
  const sat = nextDay(6, 680);
  const domes = (await call("GET", "/api/domes")).data as any[];
  assert.ok(domes.every((d) => d.max_guests >= 3), "todos los domos reciben al menos 3");
  // Domo de 2 incluidas: la 3.ª persona entra pagando persona adicional; la 4.ª no cabe.
  const tres = await book(1, sat, plus(sat, 1), { guests: 3 });
  assert.equal(tres.status, 200);
  assert.match(String(tres.data.summary), /Huéspedes adicionales: \$70\.000/);
  assert.equal((await book(3, sat, plus(sat, 1), { guests: 4 })).status, 400);
  // Solo el administrador cambia el máximo, y dentro de un rango válido.
  assert.equal((await call("PUT", "/api/domes/3/max-guests", { body: { max_guests: 4 } })).status, 401);
  assert.equal((await call("PUT", "/api/domes/3/max-guests", { auth: admin(), body: { max_guests: 1 } })).status, 400);
  assert.equal((await call("PUT", "/api/domes/3/max-guests", { auth: admin(), body: { max_guests: 4 } })).status, 200);
  assert.equal((await book(3, sat, plus(sat, 1), { guests: 4 })).status, 200);
  const avail = (await call("GET", `/api/availability?checkIn=${plus(sat, 7)}&checkOut=${plus(sat, 8)}`)).data as any[];
  assert.equal(avail.find((d) => d.id === 3).max_guests, 4);
});
test("voy en camino: con permiso, solo el día de llegada; el panel ve el tiempo y la ubicación se borra al llegar", async () => {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
  const n = 4242001;
  const r = await book(6, today, plus(today, 1), {}, n);
  assert.equal(r.status, 200);
  const code = r.data.reservation_code;
  const contact = guest(n).email;
  const trip = (body: Record<string, any>) => call("POST", "/api/trip", { body: { code, contact, ...body } });
  const row = async () => (await call("GET", "/api/reservations", { auth: admin() })).data.find((x: any) => x.reservation_code === code);

  // Sin autorización expresa no se activa; con otro contacto no se encuentra la reserva.
  assert.equal((await trip({ action: "start", lat: 4.6, lng: -74.08 })).status, 400);
  assert.equal((await call("POST", "/api/trip", { body: { code, contact: "otro@test.invalid", action: "start", consent: true, lat: 4.6, lng: -74.08 } })).status, 404);
  assert.equal((await trip({ action: "start", consent: true, lat: 999, lng: 0 })).status, 400);

  // Sin ubicación del glamping configurada: queda "en camino" pero sin tiempo.
  let s = await trip({ action: "start", consent: true, lat: 4.6, lng: -74.08, accuracy: 20 });
  assert.equal(s.status, 200);
  assert.equal(s.data.status, "en_camino");
  assert.equal(s.data.eta_source, "sin_destino");

  // Solo el equipo configura dónde queda el glamping.
  assert.equal((await call("PUT", "/api/trip/destination", { body: { lat: 4.28, lng: -74.4 } })).status, 401);
  assert.equal((await call("PUT", "/api/trip/destination", { auth: admin(), body: { lat: 4.28, lng: -74.4 } })).status, 200);
  assert.deepEqual((await call("GET", "/api/trip/destination", { auth: admin() })).data, { lat: 4.28, lng: -74.4 });

  // Desde Bogotá: estimación de un par de horas.
  s = await trip({ action: "update", lat: 4.6, lng: -74.08 });
  assert.equal(s.data.eta_source, "estimado");
  assert.ok(s.data.eta_min > 60 && s.data.eta_min < 240, String(s.data.eta_min));
  const r1 = await row();
  assert.equal(r1.trip_status, "en_camino");
  assert.equal(r1.trip_lat, 4.6);
  assert.ok(r1.trip_eta_min > 60);

  // La búsqueda pública de reservas no muestra la ubicación.
  const pub = await call("GET", `/api/reservations/lookup?code=${code}&contact=${encodeURIComponent(contact)}`);
  assert.equal(pub.data[0].trip_lat, undefined);

  // A menos de 300 m del glamping: llegó y la ubicación se borra.
  s = await trip({ action: "update", lat: 4.2801, lng: -74.4001 });
  assert.equal(s.data.status, "llego");
  const r2 = await row();
  assert.ok(r2.trip_lat == null && r2.trip_lng == null);

  // Detener también borra la ubicación.
  await trip({ action: "start", consent: true, lat: 4.5, lng: -74.2 });
  assert.equal((await trip({ action: "stop" })).data.status, "detenido");
  assert.ok((await row()).trip_lat == null);

  // El check-in borra la ubicación aunque siga compartiendo.
  await trip({ action: "start", consent: true, lat: 4.5, lng: -74.2 });
  assert.equal((await call("PUT", `/api/reservations/${r1.id}/status`, { auth: admin(), body: { status: "Hospedado" } })).status, 200);
  const r3 = await row();
  assert.ok(r3.trip_lat == null);
  assert.equal(r3.trip_status, "llego");
  assert.equal((await trip({ action: "update", lat: 4.5, lng: -74.2 })).status, 400, "ya llegó");

  // Una reserva de otro día todavía no se puede seguir.
  const later = await book(6, plus(today, 20), plus(today, 21), {}, n + 1);
  assert.equal((await call("POST", "/api/trip", { body: { code: later.data.reservation_code, contact: guest(n + 1).email, action: "start", consent: true, lat: 4.6, lng: -74.08 } })).status, 400);
});
test("voy en camino: lee la ruta de Google y si Google falla devuelve null para usar la estimación", async () => {
  let sent: any = null;
  const ok = (async (_url: any, init: any) => {
    sent = init;
    return new Response(JSON.stringify({ routes: [{ duration: "5400s", distanceMeters: 88000 }] }), { status: 200 });
  }) as typeof fetch;
  const eta = await googleEta({ lat: 4.6, lng: -74.08 }, { lat: 4.28, lng: -74.4 }, "llave", ok);
  assert.deepEqual(eta, { minutes: 90, distance_km: 88, source: "google" });
  assert.equal(sent.headers["X-Goog-Api-Key"], "llave");
  const bad = (async () => new Response("no", { status: 403 })) as typeof fetch;
  assert.equal(await googleEta({ lat: 4.6, lng: -74.08 }, { lat: 4.28, lng: -74.4 }, "llave", bad), null);
});
test("el pasadía cuesta $250.000 y bloquea ese día", async () => {
  const thu = workday(4, 320);
  const r = await book(3, thu, thu, { booking_type: "pasadia" });
  assert.equal(r.status, 200, r.text);
  const row = (await call("GET", "/api/reservations", { auth: admin() })).data.find((x: any) => x.reservation_code === r.data.reservation_code);
  assert.equal(row.check_out, plus(thu, 1));
  assert.equal(row.total_amount, 225000); // $250.000 con 10% de jueves
});
test("no se puede reservar una fecha de entrada anterior a hoy", async () => {
  const ayer = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
  const r = await book(2, ayer, plus(ayer, 1));
  assert.equal(r.status, 400);
  assert.match(r.data.error, /anterior a hoy/);
});
test("el resumen de la reserva se guarda con comida, carne, extras y mensaje, y solo el administrador lo lee", async () => {
  const sat = nextDay(6, 420);
  const r = await book(4, sat, plus(sat, 1), {
    food_items: [{ id: 1, qty: 2, meat: "Res", preparation: "A la parrilla", side: "Papas" }],
    addons: { decorVip: true },
    decor_message: "Feliz aniversario",
    decor_occasion: "aniversario",
    decor_recipient: "Laura",
  });
  assert.equal(r.status, 200, r.text);
  assert.match(r.data.summary, new RegExp(`RESERVA ${r.data.reservation_code}`));
  assert.match(r.data.summary, /2 x .* \(Res · A la parrilla · acompañamiento: Papas\)/);
  assert.match(r.data.summary, /Decoración VIP: \$150\.000/);
  assert.match(r.data.summary, /Ocasión de la decoración: Aniversario/);
  assert.match(r.data.summary, /Para: Laura/);
  assert.match(r.data.summary, /Mensaje para la decoración: "Feliz aniversario"/);

  const sinSesion = await call("GET", `/api/reservations/${r.data.reservation_id}/summary`);
  assert.equal(sinSesion.status, 401);
  const panel = await call("GET", `/api/reservations/${r.data.reservation_id}/summary`, { auth: admin() });
  assert.equal(panel.status, 200);
  assert.match(panel.text, /Feliz aniversario/);
  assert.match(panel.text, new RegExp(r.data.reservation_code));
});
// ---------------------------------------------------------------- pasadía (8 a.m. a 6 p.m.) y estadías
const confirmRes = (id: any) => call("PUT", `/api/reservations/${id}/status`, { auth: admin(), body: { status: "Confirmada" } });
const availFor = async (q: string, dome: number) =>
  (await call("GET", `/api/availability?${q}`)).data.find((d: any) => d.id === dome);

test("un pasadía confirmado bloquea el domo para estadías que llegan o salen ese día, y para otro pasadía", async () => {
  const wed = workday(3, 560); // miércoles
  const pass = await book(5, wed, wed, { booking_type: "pasadia" });
  assert.equal(pass.status, 200, pass.text);
  assert.equal((await confirmRes(pass.data.reservation_id)).status, 200);

  // Lo que ve el huésped en el paso de domos
  assert.equal((await availFor(`checkIn=${wed}&checkOut=${wed}&type=pasadia`, 5)).isAvailable, false, "pasadía el mismo día");
  const llegaMismoDia = await availFor(`checkIn=${wed}&checkOut=${plus(wed, 1)}`, 5);
  assert.equal(llegaMismoDia.isAvailable, false, "estadía que llega ese día a las 3 p.m.");
  assert.equal(llegaMismoDia.reason, "Pasadía ese día");
  assert.equal((await availFor(`checkIn=${plus(wed, -1)}&checkOut=${wed}`, 5)).isAvailable, false, "estadía que sale ese día a las 11 a.m.");
  assert.equal((await availFor(`checkIn=${plus(wed, 1)}&checkOut=${plus(wed, 2)}`, 5)).isAvailable, true, "estadía que llega al día siguiente");
  assert.equal((await availFor(`checkIn=${plus(wed, -2)}&checkOut=${plus(wed, -1)}`, 5)).isAvailable, true, "estadía que sale el día anterior");
  assert.equal((await availFor(`checkIn=${wed}&checkOut=${plus(wed, 1)}`, 6)).isAvailable, true, "otro domo sigue libre");

  // Y el servidor lo exige aunque alguien intente reservar igual
  const llega = await book(5, wed, plus(wed, 1));
  assert.equal(llega.status, 409);
  assert.match(llega.data.error, /pasadía/);
  assert.equal((await book(5, plus(wed, -1), wed)).status, 409, "estadía que sale ese día");
  assert.equal((await book(5, plus(wed, -3), plus(wed, 2))).status, 409, "estadía que cubre el día");
  assert.equal((await book(5, wed, wed, { booking_type: "pasadia" })).status, 409, "segundo pasadía");
  assert.equal((await book(5, plus(wed, 1), plus(wed, 2))).status, 200, "estadía del día siguiente sí");
  assert.equal((await book(5, plus(wed, -2), plus(wed, -1))).status, 200, "estadía hasta el día anterior sí");
  assert.equal((await book(6, wed, wed, { booking_type: "pasadia" })).status, 200, "pasadía en otro domo sí");
});

test("una estadía confirmada bloquea el pasadía del día en que llega y del día en que sale", async () => {
  const wed = workday(3, 600);
  // Estadía de martes a miércoles en el domo 4: sale el miércoles a las 11 a.m.
  const stay = await book(4, plus(wed, -1), wed);
  assert.equal(stay.status, 200, stay.text);
  assert.equal((await confirmRes(stay.data.reservation_id)).status, 200);
  assert.equal((await availFor(`checkIn=${wed}&checkOut=${wed}&type=pasadia`, 4)).isAvailable, false, "sale a las 11 a.m.; el pasadía empieza a las 8 a.m.");
  assert.equal((await availFor(`checkIn=${plus(wed, -1)}&checkOut=${plus(wed, -1)}&type=pasadia`, 4)).isAvailable, false, "llega a las 3 p.m.; el pasadía termina a las 6 p.m.");
  assert.equal((await availFor(`checkIn=${plus(wed, 1)}&checkOut=${plus(wed, 1)}&type=pasadia`, 4)).isAvailable, true, "el jueves queda libre");
  assert.equal((await book(4, wed, wed, { booking_type: "pasadia" })).status, 409);
  assert.equal((await book(4, plus(wed, 1), plus(wed, 1), { booking_type: "pasadia" })).status, 200);
  // Dos estadías seguidas el mismo día (una sale 11 a.m., otra llega 3 p.m.) siguen permitidas
  assert.equal((await book(4, wed, plus(wed, 1))).status, 200);
});

test("estadía de domingo a lunes: ese lunes no se puede pedir pasadía en ese domo (sale 11 a.m., el pasadía empieza 7 a.m.)", async () => {
  const mon = workday(1, 700);
  const sun = plus(mon, -1);
  const stay = await book(1, sun, mon);
  assert.equal(stay.status, 200, stay.text);
  assert.equal((await confirmRes(stay.data.reservation_id)).status, 200);
  const a = await availFor(`checkIn=${mon}&checkOut=${mon}&type=pasadia`, 1);
  assert.equal(a.isAvailable, false);
  assert.equal(a.reason, "Reservado");
  assert.equal((await book(1, mon, mon, { booking_type: "pasadia" })).status, 409);
  // Cualquier día: una estadía que termina en un día bloquea el pasadía de ese día
  const tue = plus(mon, 1);
  const stay2 = await book(2, mon, tue);
  assert.equal((await confirmRes(stay2.data.reservation_id)).status, 200);
  assert.equal((await book(2, tue, tue, { booking_type: "pasadia" })).status, 409, "martes, después de la estadía lunes-martes");
  assert.equal((await book(2, mon, mon, { booking_type: "pasadia" })).status, 409, "lunes, el día que llega");
  assert.equal((await book(1, tue, tue, { booking_type: "pasadia" })).status, 200, "el domo 1 queda libre el martes");
});

test("pasadía: solo de lunes a jueves y nunca en festivo (un lunes festivo cuenta como fin de semana)", async () => {
  const fest = holidayMonday();
  const r = await book(3, fest, fest, { booking_type: "pasadia" });
  assert.equal(r.status, 400);
  assert.match(r.data.error, /lunes a jueves.*festivos/);
  const fri = workday(5, 720);
  assert.equal((await book(3, fri, fri, { booking_type: "pasadia" })).status, 400, "viernes");
  const tue = workday(2, 720);
  assert.equal((await book(3, tue, tue, { booking_type: "pasadia" })).status, 200, "martes normal");
});

test("fotos de masajes: todos las ven, solo el administrador las sube o las quita", async () => {
  assert.deepEqual((await call("GET", "/api/massage-photos")).data, []);
  const url = "/assets/images/masaje-prueba.webp";
  assert.equal((await call("POST", "/api/massage-photos", { body: { url } })).status, 401, "sin sesión");
  assert.equal((await call("POST", "/api/massage-photos", { auth: token(SUBADMIN), body: { url } })).status, 403, "recepción no");
  assert.equal((await call("POST", "/api/massage-photos", { auth: admin(), body: { url: "https://otro-sitio.com/x.jpg" } })).status, 400, "solo fotos subidas al sitio");
  const ok = await call("POST", "/api/massage-photos", { auth: admin(), body: { url } });
  assert.equal(ok.status, 200, ok.text);
  const list = (await call("GET", "/api/massage-photos")).data;
  assert.deepEqual(list.map((p: any) => p.url), [url]);
  assert.equal((await call("DELETE", `/api/massage-photos/${ok.data.id}`)).status, 401, "borrar sin sesión");
  assert.equal((await call("DELETE", `/api/massage-photos/${ok.data.id}`, { auth: admin() })).status, 200);
  assert.deepEqual((await call("GET", "/api/massage-photos")).data, []);
});

test("los festivos del servidor y del sitio coinciden", async () => {
  for (const year of [2026, 2027, 2028, 2029, 2030]) {
    assert.deepEqual([...getColombiaHolidays(year)].sort(), [...siteHolidays(year)].sort(), `año ${year}`);
  }
  assert.ok(isColombianHoliday("2026-12-08") && isColombianHoliday("2027-01-11"), "8 de diciembre y Reyes 2027 (lunes 11)");
});

test("al confirmar, administración no puede dejar un pasadía y una estadía chocando", async () => {
  const wed = workday(3, 640);
  const pass = await book(3, wed, wed, { booking_type: "pasadia" });
  const stay = await book(3, wed, plus(wed, 2)); // pendientes: las dos se aceptan
  assert.equal(pass.status, 200, pass.text);
  assert.equal(stay.status, 200, stay.text);
  assert.equal((await confirmRes(pass.data.reservation_id)).status, 200);
  const second = await confirmRes(stay.data.reservation_id);
  assert.equal(second.status, 409);
  assert.match(second.data.error, new RegExp(pass.data.reservation_code));
  // Se guarda el tipo en la reserva y el resumen dice el horario
  const row = (await call("GET", "/api/reservations", { auth: admin() })).data.find((x: any) => x.id === pass.data.reservation_id);
  assert.equal(row.booking_type, "pasadia");
  assert.match(pass.data.summary, /Pasadía \(7:00 a\.m\. a 2:00 p\.m\.\)/);
});

test("los domos muestran fogata comunitaria (no propia) y frigobar con bebidas y snacks", async () => {
  // Textos que ya estaban guardados antes del cambio
  const oldFeatures = "Jacuzzi privado de hidromasaje, Baño privado, Zona de fogata privada, Nevera tipo bar con bebidas, Canastas de snacks (costo adicional), Parqueadero gratis";
  const fixed = fixDomeFeatures(oldFeatures);
  assert.equal(fixed, `Jacuzzi privado de hidromasaje, Baño privado, Parqueadero gratis, ${FIRE_PIT_FEATURE}, ${MINIBAR_FEATURE}`);
  assert.equal(fixDomeFeatures(fixed), fixed); // aplicarlo dos veces no duplica nada
  assert.equal(fixDomeDescription("baño privado, zona de fogata privada y vista"), "baño privado, acceso a la fogata comunitaria y vista");
  assert.ok(!MINIBAR_FEATURE.includes(",") && !FIRE_PIT_FEATURE.includes(","), "la página separa las comodidades por comas");

  const domes = (await call("GET", "/api/domes")).data;
  assert.ok(domes.length > 0);
  for (const d of domes) {
    assert.doesNotMatch(`${d.description} ${d.features}`, /fogata privada|zona de fogata|nevera tipo bar/i);
    assert.match(d.features, /Fogata comunitaria/);
    assert.match(d.features, /Frigobar/);
  }
});
test("con decoración son obligatorios la ocasión, el nombre de quien recibe y el mensaje", async () => {
  const sat = nextDay(6, 440);
  const sinNombre = await book(4, sat, plus(sat, 1), { addons: { decorBasic: true }, decor_occasion: "novia", decor_message: "¿Quieres ser mi novia?" });
  assert.equal(sinNombre.status, 400);
  assert.match(sinNombre.data.error, /ocasión/);
  const ocasionRara = await book(4, sat, plus(sat, 1), { addons: { decorBasic: true }, decor_occasion: "otra", decor_recipient: "Ana", decor_message: "Hola" });
  assert.equal(ocasionRara.status, 400);
  const ok = await book(4, sat, plus(sat, 1), { addons: { decorBasic: true }, decor_occasion: "matrimonio", decor_recipient: "Ana", decor_message: "¿Te casas conmigo?" });
  assert.equal(ok.status, 200, ok.text);
  assert.match(ok.data.summary, /Ocasión de la decoración: Pedir matrimonio/);
});
test("al borrar sus datos, el resumen de la reserva ya no muestra al huésped pero conserva código y montos", async () => {
  const sat = nextDay(6, 440);
  const email = "privacidad.resumen@test.invalid";
  const r = await book(5, sat, plus(sat, 1), { customer: { name: "Laura Privacidad Prueba", email, phone: "3009998877" } });
  assert.equal(r.status, 200, r.text);
  const del = await call("POST", "/api/privacy/delete", { body: { code: r.data.reservation_code, contact: email, confirm: true } });
  assert.equal(del.status, 200, del.text);
  const panel = await call("GET", `/api/reservations/${r.data.reservation_id}/summary`, { auth: admin() });
  assert.equal(panel.status, 200);
  assert.doesNotMatch(panel.text, /Privacidad Prueba|privacidad\.resumen|3009998877/);
  assert.match(panel.text, new RegExp(`RESERVA ${r.data.reservation_code}`));
  assert.match(panel.text, /TOTAL: \$/);
});
test("las pendientes no bloquean; solo una reserva confirmada ocupa el domo", async () => {
  const sat = nextDay(6, 340);
  // Sin confirmar, varias personas pueden pedir el mismo domo y fecha.
  const results = await Promise.all([1, 2, 3, 4, 5].map((n) => book(4, sat, plus(sat, 1), {}, 1000 + n)));
  assert.equal(results.filter((r) => r.status === 200).length, 5, results.map((r) => r.status).join(","));
  const all = (await call("GET", "/api/reservations", { auth: admin() })).data as any[];
  const ids = results.map((r) => all.find((x) => x.reservation_code === r.data.reservation_code).id);
  // Administración confirma una; la segunda ya no se puede confirmar en esas fechas.
  assert.equal((await call("PUT", `/api/reservations/${ids[0]}/status`, { auth: admin(), body: { status: "Confirmada" } })).status, 200);
  const second = await call("PUT", `/api/reservations/${ids[1]}/status`, { auth: admin(), body: { status: "Confirmada" } });
  assert.equal(second.status, 409);
  assert.match(second.data.error, /ya tiene la reserva confirmada/);
  // Con una confirmada, las fechas que se montan chocan; las contiguas no.
  assert.equal((await book(4, plus(sat, 0), plus(sat, 3))).status, 409);
  assert.equal((await book(4, plus(sat, 1), plus(sat, 2))).status, 200);
  // Cancelar otra pendiente no tiene problema.
  assert.equal((await call("PUT", `/api/reservations/${ids[2]}/status`, { auth: admin(), body: { status: "Cancelada" } })).status, 200);
});
test("el resumen trae el abono mínimo del 30% y el medio de pago", async () => {
  const sat = nextDay(6, 660);
  const r = await book(5, sat, plus(sat, 1), { payment_method: "Daviplata" });
  assert.equal(r.status, 200);
  const all = (await call("GET", "/api/reservations", { auth: admin() })).data as any[];
  const row = all.find((x) => x.reservation_code === r.data.reservation_code);
  const deposit = Math.ceil(row.total_amount * 0.3);
  assert.match(String(r.data.summary), new RegExp(`Abono mínimo para apartar \\(30%\\): \\$${deposit.toLocaleString("es-CO").replace(/\./g, "\\.")}`));
  assert.match(String(r.data.summary), /Medio de pago: Daviplata/);
  // Un medio no aceptado se cambia por Nequi.
  const otro = await book(3, sat, plus(sat, 1), { payment_method: "Bitcoin" });
  assert.match(String(otro.data.summary), /Medio de pago: Nequi/);
});
test("el mismo huésped no se duplica y los códigos son únicos", async () => {
  const a = nextDay(6, 360), b = nextDay(6, 360, 1);
  const first = await book(1, a, plus(a, 1), {}, 7777);
  const second = await book(1, b, plus(b, 1), {}, 7777);
  assert.notEqual(first.data.reservation_code, second.data.reservation_code);
  const customers = (await call("GET", "/api/customers", { auth: admin() })).data.filter((c: any) => c.email === "huesped7777@test.invalid");
  assert.equal(customers.length, 1);
  assert.equal(customers[0].total_reservations, 2);
  assert.equal(customers[0].total_spent, 700000);
  const detail = await call("GET", `/api/customers/${customers[0].id}`, { auth: admin() });
  assert.equal(detail.data.reservations.length, 2);
  assert.equal((await call("GET", "/api/customers/99999", { auth: admin() })).status, 404);
});

// ---------------------------------------------------------------- disponibilidad, mantenimiento y cancelaciones
test("la disponibilidad marca lo reservado, el mantenimiento y se libera al cancelar", async () => {
  const sat = nextDay(6, 400);
  const out = plus(sat, 1);
  const free = (await call("GET", `/api/availability?checkIn=${sat}&checkOut=${out}`)).data;
  assert.equal(free.filter((d: any) => d.isAvailable).length, 6);
  const r = await book(2, sat, out);
  let list = (await call("GET", `/api/availability?checkIn=${sat}&checkOut=${out}`)).data;
  // Pendiente: el domo sigue disponible hasta que administración confirme.
  assert.equal(list.find((d: any) => d.id === 2).isAvailable, true);
  const rid = (await call("GET", "/api/reservations", { auth: admin() })).data.find((x: any) => x.reservation_code === r.data.reservation_code).id;
  assert.equal((await call("PUT", `/api/reservations/${rid}/status`, { auth: admin(), body: { status: "Confirmada" } })).status, 200);
  list = (await call("GET", `/api/availability?checkIn=${sat}&checkOut=${out}`)).data;
  const d2 = list.find((d: any) => d.id === 2);
  assert.equal(d2.isAvailable, false);
  assert.equal(d2.reason, "Reservado");
  // bloqueo por mantenimiento en otro domo
  assert.equal((await call("POST", "/api/maintenance", { auth: admin(), body: { dome_id: 1, start_date: sat, end_date: out, reason: "Limpieza", user_name: "Prueba" } })).status, 200);
  list = (await call("GET", `/api/availability?checkIn=${sat}&checkOut=${out}`)).data;
  assert.equal(list.find((d: any) => d.id === 1).reason, "Mantenimiento");
  assert.equal((await book(1, sat, out)).status, 409);
  // no se puede bloquear un domo con reservas en esas fechas
  assert.equal((await call("POST", "/api/maintenance", { auth: admin(), body: { dome_id: 2, start_date: sat, end_date: out, reason: "x" } })).status, 400);
  const blocks = await call("GET", "/api/maintenance", { auth: admin() });
  assert.equal(blocks.data[0].dome_name, "Domo Huitaca");
  assert.equal((await call("DELETE", `/api/maintenance/${blocks.data[0].id}`, { auth: admin(), body: {} })).status, 200);
  assert.equal((await book(1, sat, out)).status, 200);
  // cancelar libera el domo 2
  const id = (await call("GET", "/api/reservations", { auth: admin() })).data.find((x: any) => x.reservation_code === r.data.reservation_code).id;
  assert.equal((await call("DELETE", `/api/reservations/${id}`, { auth: admin(), body: { user_name: "Prueba" } })).status, 200);
  assert.equal((await call("GET", `/api/availability?checkIn=${sat}&checkOut=${out}`)).data.find((d: any) => d.id === 2).isAvailable, true);
  assert.equal((await book(2, sat, out)).status, 200);
});

// ---------------------------------------------------------------- consulta del huésped, cuenta y privacidad
test("el huésped consulta por código con su correo o teléfono, y en su cuenta ve solo lo suyo", async () => {
  const sat = nextDay(6, 440);
  const r = await book(3, sat, plus(sat, 1), {}, 4242);
  const code = r.data.reservation_code;
  const ok = await call("GET", `/api/reservations/lookup?code=${code}&contact=${encodeURIComponent("HUESPED4242@test.invalid")}`);
  assert.equal(ok.data.length, 1);
  assert.equal(ok.data[0].dome_name, "Domo Bachué");
  assert.equal(ok.data[0].customer_email, undefined);
  assert.equal((await call("GET", `/api/reservations/lookup?code=${code}&contact=3000004242`)).data.length, 1);
  assert.equal((await call("GET", `/api/reservations/lookup?code=${code}&contact=otro@test.invalid`)).data.length, 0);
  assert.equal((await call("GET", "/api/reservations/lookup?code=")).status, 400);
  const mine = await call("GET", "/api/my/reservations", { auth: token("Huesped4242@test.invalid") });
  assert.equal(mine.status, 200);
  assert.equal(mine.data.length, 1);
  assert.equal(mine.data[0].reservation_code, code);
  assert.equal(mine.data[0].notes, undefined);
  assert.equal((await call("GET", "/api/my/reservations", { auth: token("otra@test.invalid") })).data.length, 0);
  assert.equal((await call("GET", "/api/my/reservations")).status, 401);
  assert.equal((await call("GET", "/api/my/reservations", { auth: token("huesped4242@test.invalid", false) })).status, 401);
});
test("el resumen de la reserva incluye los extras y la comida elegidos", async () => {
  const sat = nextDay(6, 480);
  const r = await book(4, sat, plus(sat, 1), { addons: { coupleMassage: true } });
  assert.equal(r.status, 200);
  assert.match(String(r.data.summary || ""), /[Mm]asaje/, "el masaje aparece en el resumen que ve administración");
});
test("masaje: solo en pareja; la masajista queda en el resumen y el precio lo pone el servidor", async () => {
  const sat = nextDay(6, 640);
  const par = await book(2, sat, plus(sat, 1), { addons: { massage: { type: "pareja", therapist: "hombre" } } });
  assert.equal(par.status, 200);
  assert.match(String(par.data.summary), /Masaje en pareja \(2 personas\) · masajista hombre: \$280\.000/);
  // El masaje individual ya no existe: se ignora y no se cobra.
  const ind = await book(3, sat, plus(sat, 1), { addons: { massage: { type: "individual", therapist: "mujer" } } });
  assert.equal(ind.status, 200);
  assert.doesNotMatch(String(ind.data.summary), /Masaje/);
  // Valores inventados por el cliente se ignoran.
  const raro = await book(1, sat, plus(sat, 1), { addons: { massage: { type: "gratis", therapist: "x" } } });
  assert.equal(raro.status, 200);
  assert.doesNotMatch(String(raro.data.summary), /Masaje/);
});
test("el huésped descarga y borra sus datos (se conservan montos y fechas)", async () => {
  const sat = nextDay(6, 480);
  const r = await book(5, sat, plus(sat, 1), { notes: "Alergia a los frutos secos", customer: { name: "Ana Prueba", email: "ana.priv@test.invalid", phone: "3011234567", document_id: "123456" } });
  const code = r.data.reservation_code;
  const exp = await call("GET", `/api/privacy/export?code=${code}&contact=ana.priv@test.invalid`);
  assert.equal(exp.status, 200);
  assert.equal(exp.data.customer.document_id, "123456");
  assert.match(exp.data.reservations[0].notes, /Alergia/);
  assert.equal((await call("POST", "/api/privacy/delete", { body: { code, contact: "ana.priv@test.invalid" } })).status, 400, "falta confirmar");
  const del = await call("POST", "/api/privacy/delete", { body: { code, contact: "ana.priv@test.invalid", confirm: true } });
  assert.equal(del.status, 200);
  assert.equal((await call("GET", `/api/privacy/export?code=${code}&contact=ana.priv@test.invalid`)).status, 404);
  const rows = (await call("GET", "/api/reservations", { auth: admin() })).data;
  const row = rows.find((x: any) => x.reservation_code === code);
  assert.equal(row.customer_name, "Cliente anonimizado");
  assert.equal(row.customer_email, "");
  assert.equal(row.notes, "");
  assert.equal(row.total_amount, 450000);
});
test("los intentos de la consulta de privacidad tienen límite", async () => {
  let last = 0;
  for (let i = 0; i < 14; i++) last = (await call("GET", "/api/privacy/export?code=EGC-0001&contact=a@b.co")).status;
  assert.equal(last, 429);
});

// ---------------------------------------------------------------- pagos y finanzas
test("los pagos actualizan el saldo, no pueden pasarse y alimentan las finanzas", async () => {
  const sat = nextDay(6, 520);
  const r = await book(1, sat, plus(sat, 1));
  const row = (await call("GET", "/api/reservations", { auth: admin() })).data.find((x: any) => x.reservation_code === r.data.reservation_code);
  const pay = (amount: number) => call("POST", "/api/payments", { auth: admin(), body: { reservation_id: row.id, amount, method: "Transferencia Bancaria", user_name: "Prueba" } });
  assert.equal((await pay(0)).status, 400);
  assert.equal((await pay(100000)).status, 200);
  let cur = (await call("GET", "/api/reservations", { auth: admin() })).data.find((x: any) => x.id === row.id);
  assert.equal(cur.payment_status, "Parcial");
  assert.equal(cur.amount_pending, 250000);
  assert.equal((await pay(999999)).status, 400);
  assert.equal((await call("POST", "/api/payments", { auth: admin(), body: { reservation_id: 99999, amount: 1000, method: "x" } })).status, 404);
  assert.equal((await pay(250000)).status, 200);
  cur = (await call("GET", "/api/reservations", { auth: admin() })).data.find((x: any) => x.id === row.id);
  assert.equal(cur.payment_status, "Pagado");
  assert.equal(cur.amount_pending, 0);
  const payments = (await call("GET", "/api/payments", { auth: admin() })).data;
  assert.ok(payments.some((p: any) => p.reservation_code === r.data.reservation_code && p.amount === 250000 && p.customer_name));
  const fin = (await call("GET", "/api/finances/summary", { auth: admin() })).data;
  assert.equal(fin.todayRevenue, 350000);
  assert.equal(fin.totalCollected, 350000);
  assert.ok(fin.totalBooked > 0 && Array.isArray(fin.dailyChart) && fin.dailyChart[0].total === 350000);
  const dash = (await call("GET", "/api/dashboard/metrics", { auth: admin() })).data;
  assert.equal(dash.activeDomesList.length, 6);
  assert.ok(dash.pendingReservations > 0 && dash.reservationsToday > 0);
  assert.equal((await call("GET", "/api/analytics/charts", { auth: admin() })).data.domeOccupancy.length, 6);
});
test("cambiar el estado de una reserva queda registrado", async () => {
  const row = (await call("GET", "/api/reservations", { auth: admin() })).data[0];
  assert.equal((await call("PUT", `/api/reservations/${row.id}/status`, { auth: admin(), body: { status: "Confirmada", user_name: "Prueba" } })).status, 200);
  assert.equal((await call("GET", "/api/reservations", { auth: admin() })).data.find((x: any) => x.id === row.id).status, "Confirmada");
  const audit = (await call("GET", "/api/audit", { auth: admin() })).data;
  assert.ok(audit.length > 3 && audit.length <= 100);
  assert.ok(audit.some((a: any) => a.action === "ACTUALIZAR_ESTADO_RESERVA"));
  assert.ok(audit[0].timestamp >= audit[audit.length - 1].timestamp, "más recientes primero");
});

// ---------------------------------------------------------------- contenido editable por administración
test("domos: crear, editar precio y fotos", async () => {
  const created = await call("POST", "/api/domes", { auth: admin(), body: { name: "Domo 7", code: "DOMO-07", description: "Nuevo", capacity: 2, price_per_night: 500000, image_url: "/a.jpg", images: ["/a.jpg"], features: "x", policies: "y" } });
  assert.equal(created.status, 200);
  assert.equal(created.data.id, 7);
  assert.equal((await call("PUT", "/api/domes/7", { auth: admin(), body: { name: "Domo 7", code: "DOMO-07", description: "Nuevo", capacity: 2, price_per_night: 510000, image_url: "/a.jpg", status: "Disponible", features: "x", policies: "y" } })).status, 200);
  assert.equal((await call("PUT", "/api/domes/7/images", { auth: admin(), body: { images: ["/b.jpg", "/c.jpg"] } })).status, 200);
  const d7 = (await call("GET", "/api/domes")).data.find((d: any) => d.id === 7);
  assert.equal(d7.price_per_night, 510000);
  assert.deepEqual(d7.images, ["/b.jpg", "/c.jpg"]);
  // editar sin enviar fotos conserva las anteriores
  await call("PUT", "/api/domes/7", { auth: admin(), body: { name: "Domo 7", code: "DOMO-07", description: "Nuevo", capacity: 2, price_per_night: 520000, image_url: "/a.jpg", status: "Disponible", features: "x", policies: "y" } });
  assert.deepEqual((await call("GET", "/api/domes")).data.find((d: any) => d.id === 7).images, ["/b.jpg", "/c.jpg"]);
});
test("menú, galería, testimonios y fotos de ubicación", async () => {
  const dish = await call("POST", "/api/menu", { auth: admin(), body: { title: "Limonada", category: "Bebidas", price: 8000, sides: ["Hielo"] } });
  assert.equal(dish.status, 200);
  assert.equal((await call("PUT", `/api/menu/${dish.data.id}`, { auth: admin(), body: { price: 9000 } })).status, 200);
  const menu = (await call("GET", "/api/menu")).data.find((m: any) => m.id === dish.data.id);
  assert.equal(menu.price, 9000);
  assert.equal(menu.title, "Limonada", "los campos que no se envían se conservan");
  assert.equal(menu.sides, '["Hielo"]');

  const g = await call("POST", "/api/gallery", { auth: admin(), body: { title: "Foto nueva", media_url: "/assets/images/x.jpg" } });
  assert.equal((await call("GET", "/api/gallery")).data[0].id, g.data.id, "lo más nuevo primero");
  assert.equal((await call("DELETE", `/api/gallery/${g.data.id}`, { auth: admin() })).status, 200);
  assert.equal((await call("GET", "/api/gallery")).data.length, 12);

  const t = await call("POST", "/api/testimonials", { auth: admin(), body: { name: "Carla", comment: "Hermoso lugar", rating: 5 } });
  assert.equal(t.status, 200);
  assert.equal((await call("PUT", `/api/testimonials/${t.data.id}`, { auth: admin(), body: { image: "/assets/images/t.jpg" } })).status, 200);
  assert.equal((await call("GET", "/api/testimonials")).data[0].image, "/assets/images/t.jpg");

  assert.equal((await call("POST", "/api/location-photos", { auth: admin(), body: { url: "https://evil.example/x.jpg" } })).status, 400);
  const lp = await call("POST", "/api/location-photos", { auth: admin(), body: { url: "https://firebasestorage.googleapis.com/v0/b/x/o/y?alt=media" } });
  assert.equal(lp.status, 200);
  assert.equal((await call("GET", "/api/location-photos")).data.length, 1);
  assert.equal((await call("DELETE", `/api/location-photos/${lp.data.id}`, { auth: admin() })).status, 200);
});
test("subir archivos: solo imágenes y videos permitidos, desde un data URL", async () => {
  const png = "data:image/png;base64," + Buffer.from("png-de-prueba").toString("base64");
  const up = await call("POST", "/api/upload-image", { auth: admin(), body: { domeId: 1, imageData: png } });
  assert.equal(up.status, 200);
  assert.match(up.data.url, /^\/assets\/images\/image_/);
  assert.equal(uploader.saved.length, 1);
  assert.equal((await call("GET", "/api/domes")).data[0].images[0], up.data.url, "se agrega a las fotos del domo");
  const media = await call("POST", "/api/upload-media", { auth: admin(), body: { mediaData: "data:video/mp4;base64," + Buffer.from("v").toString("base64") } });
  assert.equal(media.data.media_type, "video");
  assert.equal((await call("POST", "/api/upload-image", { auth: admin(), body: { imageData: "data:application/pdf;base64,AAAA" } })).status, 400);
  assert.equal((await call("POST", "/api/upload-image", { auth: admin(), body: { imageData: "no-es-un-data-url" } })).status, 400);
  assert.equal((await call("POST", "/api/upload-video", { auth: admin(), body: { videoData: png } })).status, 400, "una imagen no es un video");
});
test("ajustes y usuarios", async () => {
  assert.equal((await call("PUT", "/api/settings", { auth: admin(), body: { glamping_name: "Eco Glamping Chinauta", extra: "valor" } })).status, 200);
  const s = (await call("GET", "/api/settings", { auth: admin() })).data;
  assert.equal(s.extra, "valor");
  assert.equal(s.currency, "COP");
  assert.equal((await call("POST", "/api/users", { auth: admin(), body: { username: "ana", password: "corta" } })).status, 400);
  assert.equal((await call("POST", "/api/users", { auth: admin(), body: { username: "ana", password: "una-clave-larga", full_name: "Ana", email: "ana@x.co", role: "ADMIN" } })).status, 200);
  assert.equal((await call("POST", "/api/users", { auth: admin(), body: { username: "ana", password: "una-clave-larga" } })).status, 400, "usuario repetido");
  const users = (await call("GET", "/api/users", { auth: admin() })).data;
  assert.equal(users.length, 1);
  assert.equal(users[0].password_hash, undefined);
});

// ---------------------------------------------------------------- respuestas siempre en JSON
test("JSON mal formado, rutas inexistentes y cuerpos vacíos responden JSON", async () => {
  const bad = await call("POST", "/api/reservations", { raw: "{no es json" });
  assert.equal(bad.status, 400);
  assert.ok(bad.type.includes("application/json"));
  const plain = await call("POST", "/api/reservations", { raw: "hola", type: "text/plain" });
  assert.equal(plain.status, 400);
  assert.ok(plain.type.includes("application/json"));
  const nope = await call("GET", "/api/ruta-que-no-existe", { auth: admin() });
  assert.equal(nope.status, 404);
  assert.ok(nope.type.includes("application/json"));
});

test("recepción ve reservas pero no usuarios, auditoría, ajustes ni precios", async () => {
  const sub = token(SUBADMIN);
  assert.equal((await call("GET", "/api/reservations", { auth: sub })).status, 200);
  assert.equal((await call("GET", "/api/users", { auth: sub })).status, 403);
  assert.equal((await call("GET", "/api/audit", { auth: sub })).status, 403);
  assert.equal((await call("GET", "/api/settings", { auth: sub })).status, 403);
  assert.equal((await call("PUT", "/api/domes/1", { auth: sub, body: { price_per_night: 1 } })).status, 403);
  assert.equal((await call("GET", "/api/auth/me", { auth: sub })).data.role, "RECEPCION");
  assert.equal((await call("GET", "/api/auth/me", { auth: admin() })).data.role, "SUPERADMIN");
  assert.equal((await call("GET", "/api/auth/me", { auth: token("otro@test.invalid") })).status, 401);
});

test("inventario del bar: solo el administrador; suma y resta sin bajar de cero", async () => {
  const sub = token(SUBADMIN);
  assert.equal((await call("GET", "/api/bar-inventory")).status, 401);
  assert.equal((await call("GET", "/api/bar-inventory", { auth: sub })).status, 403);
  assert.equal((await call("POST", "/api/bar-inventory", { auth: sub, body: { name: "Ron", quantity: 1 } })).status, 403);
  assert.equal((await call("POST", "/api/bar-inventory", { auth: admin(), body: { name: "  " } })).status, 400);
  assert.equal((await call("POST", "/api/bar-inventory", { auth: admin(), body: { name: "Ron", quantity: -1 } })).status, 400);
  const made = await call("POST", "/api/bar-inventory", { auth: admin(), body: { name: "Ron", quantity: 3, min_quantity: 2, price: 90000 } });
  assert.equal(made.status, 200);
  const path = `/api/bar-inventory/${made.data.id}`;
  assert.equal((await call("POST", path + "/move", { auth: admin(), body: { delta: -1 } })).data.quantity, 2);
  assert.equal((await call("POST", path + "/move", { auth: admin(), body: { delta: -10 } })).data.quantity, 0);
  assert.equal((await call("POST", path + "/move", { auth: admin(), body: { delta: 1.5 } })).status, 400);
  assert.equal((await call("PUT", path, { auth: admin(), body: { name: "Ron añejo", quantity: 8, min_quantity: 2, price: 90000 } })).status, 200);
  assert.equal((await call("GET", "/api/bar-inventory", { auth: admin() })).data[0].quantity, 8);
  assert.equal((await call("DELETE", path, { auth: admin() })).status, 200);
  assert.equal((await call("POST", path + "/move", { auth: admin(), body: { delta: 1 } })).status, 404);
});

test("el administrador da y quita acceso de recepción desde el panel (sin tocar variables)", async () => {
  const nueva = "nueva.recepcion@test.invalid";
  assert.equal((await call("GET", "/api/auth/me", { auth: token(nueva) })).status, 401); // todavía no tiene acceso
  const add = await call("POST", "/api/staff", { auth: admin(), body: { email: "  Nueva.Recepcion@Test.Invalid ", name: "Ana" } });
  assert.equal(add.status, 200);
  const me = await call("GET", "/api/auth/me", { auth: token(nueva) });
  assert.equal(me.status, 200);
  assert.equal(me.data.role, "RECEPCION");
  // con correo sin verificar no entra
  assert.equal((await call("GET", "/api/auth/me", { auth: token(nueva, false) })).status, 401);
  // tiene los mismos límites de recepción
  assert.equal((await call("GET", "/api/reservations", { auth: token(nueva) })).status, 200);
  assert.equal((await call("GET", "/api/audit", { auth: token(nueva) })).status, 403);
  assert.equal((await call("GET", "/api/staff", { auth: token(nueva) })).status, 403);
  assert.equal((await call("POST", "/api/staff", { auth: token(nueva), body: { email: "otro@test.invalid" } })).status, 403);
  assert.equal((await call("DELETE", "/api/staff/" + encodeURIComponent(ADMIN), { auth: token(nueva) })).status, 403);
  assert.equal((await call("PUT", "/api/domes/1", { auth: token(nueva), body: { price_per_night: 1 } })).status, 403);
  // el administrador ve la lista, con la cuenta fija de administración y la nueva
  const list = (await call("GET", "/api/staff", { auth: admin() })).data;
  assert.ok(list.some((m: any) => m.email === ADMIN && m.role === "SUPERADMIN" && m.fixed));
  assert.ok(list.some((m: any) => m.email === nueva && m.role === "RECEPCION" && m.name === "Ana" && !m.fixed));
  // quedó registrado en la auditoría
  const audit = (await call("GET", "/api/audit", { auth: admin() })).data;
  assert.ok(audit.some((a: any) => a.action === "AGREGAR_RECEPCION" && String(a.details).includes(nueva)));
  // al quitarlo, pierde el acceso
  assert.equal((await call("DELETE", "/api/staff/" + encodeURIComponent(nueva), { auth: admin() })).status, 200);
  assert.equal((await call("GET", "/api/auth/me", { auth: token(nueva) })).status, 401);
});

test("recepción aplica un código en una reserva manual y la reserva bloquea el domo, pero no crea ni cambia códigos", async () => {
  const sub = token(SUBADMIN);
  // el administrador crea el código; recepción no puede crearlo ni apagarlo
  const created = await call("POST", "/api/promo-codes", { auth: admin(), body: { code: "equipo15", percent: 15 } });
  assert.equal(created.status, 200);
  assert.equal((await call("POST", "/api/promo-codes", { auth: sub, body: { code: "PROPIO", percent: 20 } })).status, 403);
  assert.equal((await call("PUT", "/api/promo-codes/" + created.data.id, { auth: sub, body: { code: "EQUIPO15", percent: 20, active: 1 } })).status, 403);
  assert.equal((await call("GET", "/api/promo-codes/validate?code=equipo15")).data.percent, 15);
  // reserva manual (sábado, sin descuento de entre semana) con el código: 15% sobre la habitación
  const sat = nextDay(6, 60, 3);
  const made = await call("POST", "/api/reservations", { auth: sub, body: {
    dome_id: 1, check_in: sat, check_out: plus(sat, 1), guests: 2, consent, customer: guest(777), promo_code: "EQUIPO15", user_name: "Ana",
  } });
  assert.equal(made.status, 200);
  const dome = (await call("GET", "/api/domes")).data.find((d: any) => d.id === 1);
  const row = (await call("GET", "/api/reservations", { auth: sub })).data.find((r: any) => r.reservation_code === made.data.reservation_code);
  assert.equal(row.total_amount, dome.price_per_night - Math.round(dome.price_per_night * 0.15));
  // recepción la deja confirmada
  assert.equal((await call("PUT", `/api/reservations/${made.data.reservation_id}/status`, { auth: sub, body: { status: "Confirmada", user_name: "Ana" } })).status, 200);
  // ese domo queda bloqueado para esas fechas: nadie más puede reservarlo
  const again = await book(1, sat, plus(sat, 1));
  assert.equal(again.status, 409);
  const avail = (await call("GET", `/api/availability?checkIn=${sat}&checkOut=${plus(sat, 1)}`)).data;
  const d1 = avail.find((d: any) => d.id === 1);
  assert.equal(d1.isAvailable, false);
  assert.equal(d1.reason, "Reservado");
  assert.equal(avail.find((d: any) => d.id === 2).isAvailable, true); // los demás domos siguen libres
});

test("no se puede dar acceso con un correo inválido ni repetir a un administrador", async () => {
  assert.equal((await call("POST", "/api/staff", { auth: admin(), body: { email: "no-es-correo" } })).status, 400);
  assert.equal((await call("POST", "/api/staff", { auth: admin(), body: { email: ADMIN } })).status, 400);
});

test("las gráficas usan datos reales, no cifras de ejemplo", async () => {
  const r = await call("GET", "/api/analytics/charts", { auth: admin() });
  assert.equal(r.status, 200);
  assert.equal(r.data.monthlyRevenue.length, 6);
  assert.notEqual(r.data.summary.avgTicketCOP, 412000);
  assert.notEqual(r.data.summary.avgOccupancy, 84.2);
  assert.ok(r.data.domeOccupancy.every((d: any) => d.occupancyRate >= 0 && d.occupancyRate <= 100));
});

test("la política de mascotas es una sola en todos los domos", async () => {
  const domes = (await call("GET", "/api/domes")).data;
  assert.ok(domes.every((d: any) => !/No se admiten mascotas|bajo solicitud/i.test(d.policies)));
  assert.ok(domes.some((d: any) => /30.000 por mascota/.test(d.policies)));
});

// ---------------------------------------------------------------- menú aprobado
const parseList = (v: any) => (typeof v === "string" ? JSON.parse(v || "[]") : v || []);
test("el menú inicial del servidor coincide con el menú aprobado (platos, fotos, descripciones y precios)", async () => {
  const api = (await call("GET", "/api/menu")).data;
  const want = DEFAULT_MENU_ITEMS;
  assert.equal(api.length >= want.length, true);
  for (const w of want) {
    const a = api.find((x: any) => x.id === w.id);
    assert.ok(a, `falta el plato ${w.id}`);
    for (const k of ["item_number", "title", "title_en", "category", "category_en", "description", "description_en", "beverage", "beverage_en", "price", "image", "badge", "badge_en"] as const)
      assert.equal(a[k], (w as any)[k], `plato ${w.id}: ${k}`);
    for (const k of ["preparations", "preparations_en", "sides", "sides_en", "images"] as const)
      assert.deepEqual(parseList(a[k]), (w as any)[k], `plato ${w.id}: ${k}`);
    assert.ok(!/unsplash/.test(String(a.image)), "sin fotos de stock");
  }
});
test("restaurar el menú original: solo administrador, reemplaza los platos y queda en la auditoría", async () => {
  assert.equal((await call("POST", "/api/menu/restore-defaults", { body: {} })).status, 401);
  assert.equal((await call("POST", "/api/menu/restore-defaults", { auth: token("otro@test.invalid"), body: {} })).status, 401);
  // el dueño cambia un plato y agrega otro
  await call("PUT", "/api/menu/1", { auth: admin(), body: { title: "Plato cambiado", price: 1, image: "https://images.unsplash.com/x" } });
  await call("POST", "/api/menu", { auth: admin(), body: { title: "Plato extra", category: "Bebidas", price: 5000 } });
  const r = await call("POST", "/api/menu/restore-defaults", { auth: admin(), body: {} });
  assert.equal(r.status, 200);
  const menu = (await call("GET", "/api/menu")).data;
  assert.deepEqual(menu.map((m: any) => m.id).sort(), DEFAULT_MENU_ITEMS.map((m) => m.id).sort());
  const one = menu.find((m: any) => m.id === 1);
  assert.equal(one.title, DEFAULT_MENU_ITEMS[0].title);
  assert.equal(one.price, 60000);
  assert.ok(String(one.image).startsWith("/assets/images/"));
  const log = (await call("GET", "/api/audit", { auth: admin() })).data;
  assert.ok(log.some((l: any) => l.action === "RESTAURAR_MENU"));
  // un plato nuevo después de restaurar recibe un id nuevo (sin chocar con los restaurados)
  const nuevo = await call("POST", "/api/menu", { auth: admin(), body: { title: "Limonada 2", category: "Bebidas", price: 8000 } });
  assert.equal(nuevo.status, 200);
  assert.ok(Number(nuevo.data.id) > 5);
});

// ---------------------------------------------------------------- seguridad
test("límite de intentos: la validación de códigos promo frena el abuso (429 con Retry-After)", async () => {
  const strict = createApp({
    store: new MemoryStore(), uploader,
    env: { FIREBASE_PROJECT_ID: PROJECT, ADMIN_EMAILS: ADMIN } as NodeJS.ProcessEnv,
    getCert: async () => undefined,
  });
  const srv = http.createServer(strict);
  await new Promise<void>((r) => srv.listen(0, r));
  const url = `http://127.0.0.1:${(srv.address() as any).port}/api/promo-codes/validate?code=X&check_in=2030-01-01`;
  let last: Response | undefined;
  for (let i = 0; i < 32; i++) last = await fetch(url);
  srv.close();
  assert.equal(last!.status, 429);
  assert.ok(last!.headers.get("retry-after"));
  assert.ok((last!.headers.get("content-type") || "").includes("application/json"));
});
test("cuerpos de más de 1 MB se rechazan (413) fuera de las subidas del administrador", async () => {
  const big = JSON.stringify({ customer: { name: "x".repeat(1_500_000) } });
  const r = await call("POST", "/api/reservations", { raw: big });
  assert.equal(r.status, 413);
  assert.ok(r.type.includes("application/json"));
});
test("las respuestas de la API llevan cabeceras de seguridad y no revelan Express", async () => {
  const res = await fetch(base + "/api/domes");
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.equal(res.headers.get("x-powered-by"), null);
});

(async () => {
  const server = http.createServer(app);
  await new Promise<void>((r) => server.listen(0, r));
  base = `http://127.0.0.1:${(server.address() as any).port}`;
  let failed = 0;
  for (const [name, fn] of cases) {
    try { await fn(); console.log(`ok   ${name}`); }
    catch (e: any) { failed++; console.log(`FAIL ${name}\n     ${String(e.message).split("\n").slice(0, 4).join("\n     ")}`); }
  }
  server.close();
  console.log(`\n${cases.length - failed}/${cases.length} pruebas correctas (${useFirestore ? "Firestore falso" : "memoria"})`);
  process.exit(failed ? 1 : 0);
})();
