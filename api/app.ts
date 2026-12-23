/**
 * Servidor de Eco Glamping Chinauta (Express) sobre la capa de datos `Store`.
 * Se usa igual en Vercel (api/index.ts) y en local (server.ts). No abre ningún puerto por sí mismo.
 */
import express from "express";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { GoogleGenAI } from "@google/genai";
import { verifyFirebaseIdToken, normalizeEmail } from "../server-auth.js";
import { sqlTime, type Row, type Store } from "./store.js";
import type { Uploader } from "./uploads.js";
import { SEED } from "./seed-data.js";
import { notifyReservation } from "./notify.js";
import { isColombianHoliday } from "./holidays.js";
import { buildBookingSummary, clipText, parseDetails, type BookingDetails } from "./summary.js";
import {
  ARRIVAL_KM, CLEARED_TRIP_LOCATION, GOOGLE_MIN_INTERVAL_MS, TRIP_EXPIRE_MS,
  estimateEta, googleEta, haversineKm, validLatLng, type Eta, type LatLng,
} from "./trips.js";

// Masajes (60 min), solo en pareja. Mismo valor que src/config/business.ts (MASSAGE_PRICES): cambiar ambos juntos.
export const MASSAGE_PRICES = { pareja: 280000 } as const;

export interface AppDeps {
  store: Store;
  uploader: Uploader;
  env?: NodeJS.ProcessEnv;
  /** Llaves públicas de Firebase (se puede sustituir en pruebas). */
  getCert?: (kid: string) => Promise<string | undefined>;
  now?: () => Date;
}

// Version of the terms and privacy text shown to the guest (see src/config/legal.ts). Change it when the text changes.
export const LEGAL_TERMS_VERSION = "2026-11-12";
// Promo codes add 5, 10 or 15% on top of the 10% weekday discount (the administrator picks one per code).
export const PROMO_PERCENTS = [5, 10, 15];
/** Comisión del vendedor sobre el total de la reserva. Se guarda en cada reserva: si cambia, las ventas anteriores conservan la suya. */
export const SELLER_COMMISSION_PERCENT = 10;
export const WEEKDAY_DISCOUNT_PERCENT = 10;
/** Monday to Thursday and not a Colombian holiday (a holiday Monday counts as weekend). */
export function isWeekdayDate(date: string): boolean {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay(); // 0 = Sun ... 6 = Sat
  return day >= 1 && day <= 4 && !isColombianHoliday(date);
}
// Amenities shared by every dome (texts used by the one-time data fix and the seed data).
export const FIRE_PIT_FEATURE = "Fogata comunitaria (compartida con todo el glamping)";
export const MINIBAR_FEATURE = "Frigobar con gaseosas y bebidas alcohólicas + snacks (consumo aparte)";
export function fixDomeDescription(text: string): string {
  return text.replace(/zona de fogata privada|zona de fogata/gi, "acceso a la fogata comunitaria");
}
export function fixDomeFeatures(text: string): string {
  const items = text.split(",").map((s) => s.trim()).filter(Boolean)
    .filter((s) => !/fogata|nevera|frigobar|canastas? de snacks/i.test(s));
  return [...items, FIRE_PIT_FEATURE, MINIBAR_FEATURE].join(", ");
}
// Decoration occasions the guest must pick from (key sent by the app → text for admin/WhatsApp).
const DECOR_OCCASIONS: Record<string, string> = {
  novia: "Pedir que sea mi novia",
  matrimonio: "Pedir matrimonio",
  aniversario: "Aniversario",
  personalizado: "Mensaje personalizado",
};
// Una reserva solo bloquea el domo cuando administración la confirma. Mientras está pendiente
// (el huésped aún no paga el abono o no se ha revisado), el domo sigue disponible para otros.
const NOT_BLOCKING = ["Pendiente", "Pendiente de pago", "Cancelada", "Completada", "No show"];
const isBlocking = (status: string) => !NOT_BLOCKING.includes(status);

// ---------- When a dome is occupied (by the hour) ----------
// Stay: from check-in day 3:00 p.m. to check-out day 11:00 a.m.
// Day pass: guests are there 7:00 a.m. to 2:00 p.m. (Mon–Thu, not on holidays); the dome then needs cleaning,
// so it stays blocked until 4:00 p.m. That keeps the rule the owner asked for: a day pass blocks a stay that
// arrives that day (3 p.m. < 4 p.m.) and a stay that leaves that day (11 a.m. > 7 a.m.), while a stay that leaves
// at 11 a.m. and another that arrives at 3 p.m. the same day do not clash.
export const STAY_CHECKIN_HOUR = 15;
export const STAY_CHECKOUT_HOUR = 11;
export const DAYPASS_START_HOUR = 7;
export const DAYPASS_GUEST_END_HOUR = 14;
export const DAYPASS_END_HOUR = 16; // 2 p.m. + cleaning
export const DAYPASS_HOURS_LABEL = "7:00 a.m. a 2:00 p.m.";
const atHour = (date: string, hour: number) => Date.parse(`${date}T00:00:00Z`) + hour * 3600000;
const plusDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
const dayBefore = (date: string) => plusDays(date, -1);
/** True for day-pass reservations, including those saved before booking_type was stored on the row. */
export function isDayPassRow(r: Record<string, any>): boolean {
  if (r.booking_type) return r.booking_type === "pasadia";
  const det = parseDetails(r.details);
  return /^pasad/i.test(String(det?.booking_type || ""));
}
export function occupancy(kind: "pasadia" | "estadia", checkIn: string, checkOut: string): [number, number] {
  return kind === "pasadia"
    ? [atHour(checkIn, DAYPASS_START_HOUR), atHour(checkIn, DAYPASS_END_HOUR)]
    : [atHour(checkIn, STAY_CHECKIN_HOUR), atHour(checkOut, STAY_CHECKOUT_HOUR)];
}
const rowOccupancy = (r: Record<string, any>) =>
  occupancy(isDayPassRow(r) ? "pasadia" : "estadia", String(r.check_in), String(r.check_out));
/** Does an existing reservation clash with the requested occupancy? */
const clashes = (r: Record<string, any>, [start, end]: [number, number]) => {
  const [s, e] = rowOccupancy(r);
  return s < end && start < e;
};
// Abono mínimo para apartar: 30% del total. Medios de pago aceptados por ahora.
export const DEPOSIT_PERCENT = 30;
export const depositFor = (total: number) => Math.ceil((Number(total) || 0) * DEPOSIT_PERCENT / 100);
const PAYMENT_METHODS = ["Nequi", "Daviplata", "Banco Caja Social", "Bre-B"] as const;
// Máximo de personas por domo. "capacity" son las personas incluidas en el precio; las que pasan de ahí pagan
// persona adicional. Si el domo no tiene "max_guests", recibe hasta 3 (lo normal en el glamping).
export const DEFAULT_MAX_GUESTS = 3;
export const maxGuestsOf = (d: Record<string, any>) =>
  Math.min(6, Math.max(Number(d.capacity) || 2, Number(d.max_guests) || DEFAULT_MAX_GUESTS));

class UploadError extends Error {}
const UPLOAD_TYPES: Record<string, { kind: "image" | "video"; ext: string }> = {
  "image/jpeg": { kind: "image", ext: "jpg" },
  "image/png": { kind: "image", ext: "png" },
  "image/webp": { kind: "image", ext: "webp" },
  "image/gif": { kind: "image", ext: "gif" },
  "video/mp4": { kind: "video", ext: "mp4" },
  "video/webm": { kind: "video", ext: "webm" },
  "video/quicktime": { kind: "video", ext: "mov" },
};

function hashPassword(pw: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(pw, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

const jsonOrString = (v: any) => (v !== null && typeof v === "object" ? JSON.stringify(v) : v);
const sum = (rows: Row[], pick: (r: Row) => number) => rows.reduce((acc, r) => acc + (Number(pick(r)) || 0), 0);
/** Un registro con campos adicionales (conserva el tipo Row). */
const merge = (r: Row, extra: Record<string, any>): Row => ({ ...r, ...extra });

export function createApp(deps: AppDeps) {
  const { store, uploader } = deps;
  const env = deps.env || process.env;
  const now = deps.now || (() => new Date());
  const app = express();
  // Behind Vercel's proxy: use the real visitor IP (needed for the per-IP limit on privacy requests).
  app.set("trust proxy", 1);

  // Cabeceras de seguridad básicas en todas las respuestas de la API.
  app.disable("x-powered-by");
  app.use("/api", (_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  // Tamaño máximo del cuerpo: 1 MB para todo, salvo las subidas de fotos y videos del administrador (hasta 50 MB).
  const isUploadPath = (p: string) => /^\/api\/upload-(video|image|media)\/?$/i.test(p);
  const smallJson = express.json({ limit: "1mb" });
  const bigJson = express.json({ limit: "50mb" });
  app.use((req, res, next) => (isUploadPath(req.path) ? bigJson : smallJson)(req, res, next));
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));

  // Límite de intentos por visitante (en memoria, por instancia): frena abusos sin molestar al uso normal.
  const hits = new Map<string, { count: number; resetAt: number }>();
  const rateScale = Number(env.RATE_LIMIT_SCALE) > 0 ? Number(env.RATE_LIMIT_SCALE) : 1; // solo las pruebas lo cambian
  function rateLimit(name: string, baseMax: number, windowMs: number): express.RequestHandler {
    const max = baseMax * rateScale;
    return (req, res, next) => {
      const key = `${name}:${req.ip || req.socket.remoteAddress || "unknown"}`;
      const t = Date.now();
      if (hits.size > 5000) for (const [k, v] of hits) if (v.resetAt < t) hits.delete(k);
      const entry = hits.get(key);
      if (!entry || entry.resetAt < t) { hits.set(key, { count: 1, resetAt: t + windowMs }); return next(); }
      entry.count += 1;
      if (entry.count > max) {
        res.setHeader("Retry-After", String(Math.ceil((entry.resetAt - t) / 1000)));
        return res.status(429).json({ error: "Demasiados intentos. Espera unos minutos e inténtalo de nuevo." });
      }
      next();
    };
  }
  app.post("/api/reservations", rateLimit("reservations", 20, 15 * 60 * 1000));
  app.post("/api/ai/chat", rateLimit("ai", 30, 15 * 60 * 1000));
  app.get("/api/promo-codes/validate", rateLimit("promo", 30, 15 * 60 * 1000));
  app.get("/api/sellers/validate", rateLimit("seller", 30, 15 * 60 * 1000));
  app.get("/api/reservations/lookup", rateLimit("lookup", 30, 15 * 60 * 1000));
  // "Voy en camino" envía la ubicación cada pocos minutos: margen amplio, pero con tope.
  app.post("/api/trip", rateLimit("trip", 200, 15 * 60 * 1000));

  // ---------- Admin authentication (Firebase Google sign-in, verified on the server) ----------
  const FIREBASE_PROJECT_ID: string = env.FIREBASE_PROJECT_ID || (() => {
    try { return JSON.parse(fs.readFileSync(path.join(process.cwd(), "firebase-applet-config.json"), "utf8")).projectId; }
    catch { return ""; }
  })();
  const ADMIN_EMAILS: string[] = (env.ADMIN_EMAILS || "ecoglampingventas@gmail.com")
    .split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  // Subadministradores (recepción): ven todo, pero solo pueden cambiar reservas, pagos, clientes y bloqueos de mantenimiento.
  const SUBADMIN_EMAILS: string[] = (env.SUBADMIN_EMAILS || "")
    .split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  const SUBADMIN_WRITES = ["/api/reservations", "/api/payments", "/api/customers", "/api/maintenance"];
  const SUBADMIN_BLOCKED_READS = ["/api/users", "/api/audit", "/api/settings", "/api/staff", "/api/bar-inventory"];

  let certCache: { certs: Record<string, string>; expires: number } | null = null;
  const googleCert = async (kid: string): Promise<string | undefined> => {
    if (!certCache || certCache.expires <= Date.now()) {
      const r = await fetch("https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com");
      if (!r.ok) throw new Error("No se pudieron obtener las llaves de Firebase.");
      const certs = (await r.json()) as Record<string, string>;
      const m = /max-age=(\d+)/.exec(r.headers.get("cache-control") || "");
      certCache = { certs, expires: Date.now() + (m ? Number(m[1]) * 1000 : 3600_000) };
    }
    return certCache.certs[kid];
  };
  const getCert = deps.getCert || googleCert;

  const verifyToken = (token: string) => verifyFirebaseIdToken(token, { projectId: FIREBASE_PROJECT_ID, getCert });

  async function requireCustomer(req: express.Request, res: express.Response, next: express.NextFunction) {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!token) return res.status(401).json({ error: "Inicia sesión para ver tus reservas." });
    try {
      const payload = await verifyToken(token);
      if (!payload.email || payload.email_verified !== true) {
        throw new Error("Confirma tu correo electrónico para ver tus reservas.");
      }
      (req as any).customerEmail = normalizeEmail(payload.email);
      next();
    } catch (err: any) {
      res.status(401).json({ error: err.message || "No autorizado." });
    }
  }

  async function requireAdmin(req: express.Request, res: express.Response, next: express.NextFunction) {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!token) return res.status(401).json({ error: "Inicia sesión como administrador." });
    try {
      const payload = await verifyToken(token);
      if (!payload.email || payload.email_verified !== true) throw new Error("Correo no verificado.");
      const email = normalizeEmail(payload.email);
      const isSuper = ADMIN_EMAILS.includes(email);
      // Recepción: por la variable SUBADMIN_EMAILS o por la lista que el administrador mantiene en el panel (Equipo).
      if (!isSuper && !SUBADMIN_EMAILS.includes(email)) {
        const member = await store.get("staff", email);
        if (!member || member.status === "Inactivo") throw new Error("Sin permisos de administrador.");
      }
      (req as any).adminEmail = payload.email;
      (req as any).adminRole = isSuper ? "SUPERADMIN" : "RECEPCION";
      (req as any).adminName = payload.name || "";
      if (!isSuper) {
        const route = req.originalUrl.split("?")[0].toLowerCase().replace(/[/]+$/, "");
        const isRead = req.method === "GET" || req.method === "HEAD";
        const under = (list: string[]) => list.some((p) => route === p || route.startsWith(p + "/"));
        if (isRead ? under(SUBADMIN_BLOCKED_READS) : !under(SUBADMIN_WRITES)) {
          return res.status(403).json({ error: "Tu rol de recepción no tiene permiso para esta acción." });
        }
      }
      next();
    } catch (err: any) {
      res.status(401).json({ error: err.message || "No autorizado." });
    }
  }

  // Public writes: only a guest booking, the AI concierge question and the privacy deletion request.
  // Every other change (domes, menu, gallery, testimonials, promo codes, uploads, payments...) needs an admin.
  const PUBLIC_WRITES = new Set(["/api/reservations", "/api/privacy/delete", "/api/ai/chat", "/api/trip"]);
  // Public reads: only what the website shows to visitors. Any other GET under /api needs an admin (default deny).
  const PUBLIC_READS = new Set([
    "/api/domes", "/api/gallery", "/api/menu", "/api/testimonials", "/api/location-photos", "/api/massage-photos",
    "/api/availability", "/api/reservations/lookup", "/api/promo-codes/validate", "/api/sellers/validate", "/api/privacy/export",
  ]);

  app.use("/api", (req, res, next) => {
    // Express ignores letter case in routes, so the check must ignore it too (/api/RESERVATIONS).
    const full = ("/api" + req.path.replace(/\/+$/, "")).toLowerCase();
    // Customer routes (/api/my/...) check their own customer token.
    if (full.startsWith("/api/my/")) return next();
    const isRead = req.method === "GET" || req.method === "HEAD";
    const isPublic = isRead ? PUBLIC_READS.has(full) : PUBLIC_WRITES.has(full);
    if (!isPublic) return requireAdmin(req, res, next);
    next();
  });

  // ---------- Initial data (only the first time, when the collections are empty) ----------
  let seeding: Promise<void> | null = null;
  async function ensureSeeded() {
    if (!seeding) {
      seeding = (async () => {
        if (await store.get("meta", "seed_v1")) return;
        const stamp = sqlTime(now());
        const tables: [string, readonly any[]][] = [
          ["domes", SEED.domes], ["menu_items", SEED.menu_items], ["gallery_items", SEED.gallery_items],
        ];
        for (const [table, rows] of tables) {
          if ((await store.list(table, { limit: 1 })).length > 0) continue;
          for (const row of rows) await store.set(table, row.id, { ...row, created_at: stamp });
          await store.setCounter(table, Math.max(0, ...rows.map((r) => Number(r.id) || 0)));
        }
        for (const [key, value] of Object.entries(SEED.settings)) {
          if (!(await store.get("settings", key))) await store.set("settings", key, { id: key, key, value });
        }
        await store.set("meta", "seed_v1", { id: "seed_v1", at: stamp });
      })().catch((err) => { seeding = null; throw err; });
    }
    return seeding;
  }
  // Ajuste único de datos ya guardados: política de mascotas unificada ($30.000 por mascota, en todos los domos).
  let migrating: Promise<void> | null = null;
  async function ensureMigrations() {
    if (!migrating) {
      migrating = (async () => {
        if (await store.get("meta", "pets_v1")) return;
        for (const dome of await store.list("domes")) {
          const before = String(dome.policies || "");
          const after = before
            .replace("No se admiten mascotas.", "Se aceptan mascotas bien comportadas: $30.000 por mascota por estadía.")
            .replace("Pet-friendly (bajo solicitud).", "Se aceptan mascotas bien comportadas: $30.000 por mascota por estadía.");
          if (after !== before) await store.set("domes", dome.id, { ...dome, policies: after });
        }
        await store.set("meta", "pets_v1", { id: "pets_v1", at: sqlTime(now()) });
      })().then(async () => {
        // Ajuste único: la fogata es comunitaria (ningún domo tiene fogata propia) y cada domo tiene frigobar (consumo aparte). v2: texto "consumo aparte".
        if (await store.get("meta", "amenities_v2")) return;
        for (const dome of await store.list("domes")) {
          const patch: Record<string, string> = {};
          const desc = fixDomeDescription(String(dome.description || ""));
          const feats = fixDomeFeatures(String(dome.features || ""));
          if (desc !== dome.description) patch.description = desc;
          if (feats !== dome.features) patch.features = feats;
          if (Object.keys(patch).length) await store.set("domes", dome.id, { ...dome, ...patch });
        }
        await store.set("meta", "amenities_v2", { id: "amenities_v2", at: sqlTime(now()) });
      }).then(async () => {
        // Ajuste único: video propio del domo 6 (Xue Sol), si todavía no tiene uno.
        if (await store.get("meta", "dome6_video_v1")) return;
        const dome6 = await store.get("domes", 6);
        if (dome6 && !dome6.video_url) await store.set("domes", 6, { ...dome6, video_url: "/assets/videos/domo_6_user_video.mp4" });
        await store.set("meta", "dome6_video_v1", { id: "dome6_video_v1", at: sqlTime(now()) });
      }).then(async () => {
        // Ajuste único: video propio del domo 4 (Luna Chía), si todavía no tiene uno.
        if (await store.get("meta", "dome4_video_v1")) return;
        const dome4 = await store.get("domes", 4);
        if (dome4 && !dome4.video_url) await store.set("domes", 4, { ...dome4, video_url: "/assets/videos/domo_4_user_video.mp4" });
        await store.set("meta", "dome4_video_v1", { id: "dome4_video_v1", at: sqlTime(now()) });
      }).then(async () => {
        // Ajuste único: la salida es a las 11:00 a. m. en todos los domos (el domo 1 decía 12:00).
        if (await store.get("meta", "checkout_11_v1")) return;
        for (const dome of await store.list("domes")) {
          const before = String(dome.policies || "");
          const after = before.replace("Check-out: 12:00 PM", "Check-out: 11:00 AM");
          if (after !== before) await store.set("domes", dome.id, { ...dome, policies: after });
        }
        await store.set("meta", "checkout_11_v1", { id: "checkout_11_v1", at: sqlTime(now()) });
      }).catch((err) => { migrating = null; throw err; });
    }
    return migrating;
  }
  app.use("/api", async (_req, _res, next) => {
    try { await ensureSeeded(); await ensureMigrations(); next(); } catch (err) { next(err); }
  });

  const audit = async (userName: string | undefined, action: string, targetType: string, targetId: string, details: string) => {
    try {
      await store.insert("audit_logs", {
        user_name: userName || "Sistema", action, target_type: targetType, target_id: targetId, details, timestamp: sqlTime(now()),
      });
    } catch (err) {
      console.error("Audit log error:", err);
    }
  };

  const domeWithImages = (d: Row) => {
    let images: string[] = [];
    if (d.images) { try { images = JSON.parse(d.images); } catch { images = []; } }
    return { ...d, images, max_guests: maxGuestsOf(d) };
  };

  // ---------- Discount rule ----------
  // Mon–Thu check-in (not a Colombian holiday) gets 10%. A valid promo code ADDS its own 5/10/15% on top.
  async function computeDiscount(read: { list: Store["list"] }, checkIn: string, subtotal: number, promoCode?: string) {
    const weekdayPct = isWeekdayDate(checkIn) ? WEEKDAY_DISCOUNT_PERCENT : 0;
    let promoPct = 0;
    if (promoCode && String(promoCode).trim()) {
      const [row] = await read.list("promo_codes", { where: { code: String(promoCode).trim().toUpperCase() } });
      if (row && Number(row.active) === 1) promoPct = Number(row.percent) || 0;
    }
    const percent = Math.min(90, weekdayPct + promoPct);
    return { percent, amount: Math.round((subtotal * percent) / 100), weekdayPct, promoPct };
  }

  // =============================================================================================
  // Promo codes
  // =============================================================================================
  app.get("/api/promo-codes/validate", async (req, res, next) => {
    try {
      const code = String(req.query.code || "").trim().toUpperCase();
      if (!code) return res.status(400).json({ valid: false, error: "Escribe un código." });
      const [row] = await store.list("promo_codes", { where: { code } });
      if (!row || Number(row.active) !== 1) return res.status(404).json({ valid: false, error: "El código no es válido." });
      res.json({ valid: true, code: row.code, percent: row.percent });
    } catch (e) { next(e); }
  });

  app.get("/api/promo-codes", async (_req, res, next) => {
    try {
      const rows = await store.list("promo_codes");
      rows.sort((a, b) => String(a.code).localeCompare(String(b.code)));
      res.json(rows.map(({ id, code, percent, active, created_at }) => ({ id, code, percent, active, created_at })));
    } catch (e) { next(e); }
  });

  const savePromo = async (req: express.Request, res: express.Response, next: express.NextFunction, id?: string) => {
    try {
      const { code, percent, active, user_name } = req.body || {};
      const cleanCode = String(code || "").trim().toUpperCase();
      const pct = Number(percent);
      if (!cleanCode || !PROMO_PERCENTS.includes(pct)) {
        return res.status(400).json({ error: "Código obligatorio y porcentaje de 5, 10 o 15." });
      }
      const activeFlag = active === 0 ? 0 : 1;
      const result = await store.transaction(async (tx) => {
        const same = await tx.list("promo_codes", { where: { code: cleanCode } });
        if (same.some((r) => String(r.id) !== String(id))) return { conflict: true as const };
        if (id) {
          tx.update("promo_codes", id, { code: cleanCode, percent: pct, active: activeFlag });
          return { id };
        }
        const row = await tx.insert("promo_codes", { code: cleanCode, percent: pct, active: activeFlag, created_at: sqlTime(now()) });
        return { id: row.id };
      });
      if ("conflict" in result) return res.status(409).json({ error: "Ese código ya existe." });
      if (id) {
        await audit(user_name || "Admin", "ACTUALIZAR_CODIGO", "Promo", cleanCode, `Código ${cleanCode} al ${pct}%, activo: ${activeFlag === 0 ? "no" : "sí"}`);
        return res.json({ success: true });
      }
      await audit(user_name || "Admin", "CREAR_CODIGO", "Promo", cleanCode, `Código ${cleanCode} al ${pct}%`);
      res.json({ success: true, id: result.id });
    } catch (e) { next(e); }
  };
  app.post("/api/promo-codes", (req, res, next) => savePromo(req, res, next));
  app.put("/api/promo-codes/:id", (req, res, next) => savePromo(req, res, next, req.params.id));

  // Vendedores (código de referido): registran quién hizo la venta. No dan descuento.
  async function findSeller(read: { list: Store["list"] }, rawCode: unknown) {
    const code = clipText(rawCode, 20).toUpperCase();
    if (!code) return { code: "", seller: null };
    const [row] = await read.list("sellers", { where: { code } });
    return { code, seller: row && Number(row.active) === 1 ? row : null };
  }

  app.get("/api/sellers/validate", async (req, res, next) => {
    try {
      const { code, seller } = await findSeller(store, req.query.code);
      if (!seller) return res.status(404).json({ valid: false, error: "No encontramos ese código de vendedor." });
      // Al público solo se le muestra el primer nombre.
      res.json({ valid: true, code, name: String(seller.name).split(/\s+/)[0] });
    } catch (e) { next(e); }
  });

  app.get("/api/sellers", async (_req, res, next) => {
    try {
      const rows = await store.list("sellers");
      rows.sort((a, b) => String(a.name).localeCompare(String(b.name)));
      res.json(rows.map(({ id, name, code, active, created_at }) => ({ id, name, code, active, created_at })));
    } catch (e) { next(e); }
  });

  app.post("/api/sellers", async (req, res, next) => {
    try {
      const name = clipText(req.body?.name, 80).replace(/\s+/g, " ");
      const code = clipText(req.body?.code, 21).toUpperCase();
      if (!name) return res.status(400).json({ error: "Escribe el nombre del vendedor." });
      if (!/^[A-Z0-9_-]{3,20}$/.test(code)) return res.status(400).json({ error: "El código debe tener de 3 a 20 letras o números, sin espacios ni tildes." });
      const result = await store.transaction(async (tx) => {
        if ((await tx.list("sellers", { where: { code } })).length > 0) return { conflict: true as const };
        const row = await tx.insert("sellers", { name, code, active: 1, created_at: sqlTime(now()) });
        return { id: row.id };
      });
      if ("conflict" in result) return res.status(409).json({ error: "Ese código ya lo tiene otro vendedor." });
      await audit((req as any).adminEmail || "Admin", "CREAR_VENDEDOR", "Vendedor", code, `Vendedor ${name} con código ${code}`);
      res.json({ success: true, id: result.id });
    } catch (e) { next(e); }
  });

  // El código no se cambia ni se borra: así las ventas anteriores conservan a su vendedor. Se puede apagar.
  app.put("/api/sellers/:id", async (req, res, next) => {
    try {
      const row = await store.get("sellers", req.params.id);
      if (!row) return res.status(404).json({ error: "Vendedor no encontrado." });
      const active = req.body?.active === 0 ? 0 : 1;
      await store.update("sellers", req.params.id, { active });
      await audit((req as any).adminEmail || "Admin", "ACTUALIZAR_VENDEDOR", "Vendedor", String(row.code), `Código ${row.code} de ${row.name}: ${active ? "encendido" : "apagado"}`);
      res.json({ success: true });
    } catch (e) { next(e); }
  });

  // =============================================================================================
  // 1. Domes
  // =============================================================================================
  app.get("/api/domes", async (_req, res, next) => {
    try { res.json((await store.list("domes")).map(domeWithImages)); } catch (e) { next(e); }
  });

  app.post("/api/domes", async (req, res) => {
    try {
      const { name, code, description, capacity, price_per_night, image_url, images, status, features, policies, user_name } = req.body;
      const imagesStr = Array.isArray(images) ? JSON.stringify(images) : typeof images === "string" ? images : null;
      const row = await store.insert("domes", {
        name, code, description, capacity, price_per_night, image_url, images: imagesStr,
        status: status || "Disponible", features, policies, created_at: sqlTime(now()),
      });
      await audit(user_name, "CREAR_DOMO", "Domo", String(row.id), `Creación del domo ${name} (${code})`);
      res.json({ success: true, id: row.id });
    } catch (err: any) { res.status(400).json({ error: err.message }); }
  });

  app.put("/api/domes/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const { name, code, description, capacity, price_per_night, image_url, images, status, features, policies, user_name } = req.body;
      const imagesStr = Array.isArray(images) ? JSON.stringify(images) : typeof images === "string" ? images : null;
      const patch: Record<string, any> = { name, code, description, capacity, price_per_night, image_url, status, features, policies };
      if (imagesStr !== null) patch.images = imagesStr; // COALESCE: keep the current photos when none are sent
      await store.update("domes", id, patch);
      await audit(user_name, "ACTUALIZAR_DOMO", "Domo", id, `Actualización de domo ${name} (${status})`);
      res.json({ success: true });
    } catch (err: any) { res.status(400).json({ error: err.message }); }
  });

  // Solo administrador: cuántas personas recibe como máximo un domo (2 a 6, nunca menos que las incluidas).
  app.put("/api/domes/:id/max-guests", async (req, res) => {
    try {
      const { id } = req.params;
      const dome = await store.get("domes", id);
      if (!dome) return res.status(404).json({ error: "Domo no encontrado." });
      const value = Math.round(Number(req.body?.max_guests));
      const min = Math.max(2, Number(dome.capacity) || 2);
      if (!Number.isFinite(value) || value < min || value > 6) {
        return res.status(400).json({ error: `El máximo debe estar entre ${min} y 6 personas.` });
      }
      await store.update("domes", id, { max_guests: value });
      await audit(req.body?.user_name || "Admin", "ACTUALIZAR_MAX_PERSONAS", "Domo", String(id), `Máximo de personas: ${value}`);
      res.json({ success: true, max_guests: value });
    } catch (err: any) { res.status(400).json({ error: err.message }); }
  });

  app.put("/api/domes/:id/images", async (req, res) => {
    try {
      const { id } = req.params;
      const { images, user_name } = req.body;
      const imagesStr = Array.isArray(images) ? JSON.stringify(images) : typeof images === "string" ? images : null;
      await store.update("domes", id, { images: imagesStr });
      await audit(user_name, "ACTUALIZAR_FOTOS_DOMO", "Domo", id, "Actualización de galería de fotos del domo");
      res.json({ success: true });
    } catch (err: any) { res.status(400).json({ error: err.message }); }
  });

  // ---------- Uploads (admin only) ----------
  // The file type comes from the data URL's MIME type, never from the client's file name; the name is generated here.
  async function saveUpload(dataUrl: unknown, expectKind?: "image" | "video"): Promise<{ url: string; kind: "image" | "video" }> {
    const m = typeof dataUrl === "string" ? /^data:([a-z]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(dataUrl) : null;
    if (!m) throw new UploadError("El archivo debe enviarse como data URL en base64.");
    const contentType = m[1].toLowerCase();
    const type = UPLOAD_TYPES[contentType];
    if (!type) throw new UploadError("Tipo de archivo no permitido. Usa JPG, PNG, WEBP, GIF, MP4, WEBM o MOV.");
    if (expectKind && type.kind !== expectKind) throw new UploadError(`Se esperaba un archivo de tipo ${expectKind}.`);
    const url = await uploader.save(Buffer.from(m[2], "base64"), { kind: type.kind, ext: type.ext, contentType });
    return { url, kind: type.kind };
  }
  const uploadErrorStatus = (err: any) => (err instanceof UploadError ? 400 : 500);

  app.post("/api/upload-video", async (req, res) => {
    try {
      const { videoData } = req.body;
      if (!videoData) return res.status(400).json({ error: "No video data provided" });
      res.json({ success: true, url: (await saveUpload(videoData, "video")).url });
    } catch (err: any) { res.status(uploadErrorStatus(err)).json({ error: err.message }); }
  });

  app.post("/api/upload-image", async (req, res) => {
    try {
      const { domeId, imageData } = req.body;
      if (!imageData) return res.status(400).json({ error: "No image data provided" });
      const imageUrl = (await saveUpload(imageData, "image")).url;
      if (domeId) {
        try {
          const dome = await store.get("domes", domeId);
          let existing: string[] = [];
          if (dome?.images) { try { existing = JSON.parse(dome.images); } catch { existing = []; } }
          if (dome && !existing.includes(imageUrl)) {
            existing.unshift(imageUrl);
            await store.update("domes", domeId, { images: JSON.stringify(existing) });
          }
        } catch (dbErr) {
          console.warn("Could not append image to dome record:", dbErr);
        }
      }
      res.json({ success: true, url: imageUrl });
    } catch (err: any) { res.status(uploadErrorStatus(err)).json({ error: err.message }); }
  });

  app.post("/api/upload-media", async (req, res) => {
    try {
      const { mediaData } = req.body;
      if (!mediaData) return res.status(400).json({ error: "No media data provided" });
      const saved = await saveUpload(mediaData);
      res.json({ success: true, url: saved.url, media_type: saved.kind });
    } catch (err: any) {
      console.error("Upload media error:", err.message);
      res.status(uploadErrorStatus(err)).json({ error: err.message });
    }
  });

  // ---------- Location photos ----------
  const isStoredMediaUrl = (u: unknown) =>
    typeof u === "string" && (u.startsWith("/assets/") || u.startsWith("https://firebasestorage.googleapis.com/"));

  app.get("/api/location-photos", async (_req, res, next) => {
    try { res.json((await store.list("location_photos")).map(({ id, url }) => ({ id, url }))); } catch (e) { next(e); }
  });
  app.post("/api/location-photos", async (req, res) => {
    try {
      const { url } = req.body || {};
      if (!isStoredMediaUrl(url)) return res.status(400).json({ success: false, error: "URL de foto no válida." });
      const row = await store.insert("location_photos", { url, created_at: sqlTime(now()) });
      res.json({ success: true, id: Number(row.id) });
    } catch (err: any) { res.status(500).json({ success: false, error: err.message }); }
  });
  app.delete("/api/location-photos/:id", async (req, res) => {
    try { await store.remove("location_photos", req.params.id); res.json({ success: true }); }
    catch (err: any) { res.status(400).json({ success: false, error: err.message }); }
  });

  // ---------- Massage photos (Masajes page and the booking's massage step) ----------
  // Anyone can see them; only an administrator can add or remove them (see PUBLIC_READS above).
  app.get("/api/massage-photos", async (_req, res, next) => {
    try {
      const rows = await store.list("massage_photos");
      rows.sort((a, b) => Number(a.id) - Number(b.id));
      res.json(rows.map(({ id, url, caption }) => ({ id, url, caption: caption || "" })));
    } catch (e) { next(e); }
  });
  app.post("/api/massage-photos", async (req, res) => {
    try {
      const { url, caption } = req.body || {};
      if (!isStoredMediaUrl(url)) return res.status(400).json({ success: false, error: "URL de foto no válida." });
      const row = await store.insert("massage_photos", { url, caption: clipText(caption, 120), created_at: sqlTime(now()) });
      await audit((req as any).adminEmail, "SUBIR_FOTO_MASAJE", "Masajes", String(row.id), "Foto de masajes agregada");
      res.json({ success: true, id: Number(row.id) });
    } catch (err: any) { res.status(500).json({ success: false, error: err.message }); }
  });
  app.delete("/api/massage-photos/:id", async (req, res) => {
    try {
      await store.remove("massage_photos", req.params.id);
      await audit((req as any).adminEmail, "QUITAR_FOTO_MASAJE", "Masajes", req.params.id, "Foto de masajes quitada");
      res.json({ success: true });
    } catch (err: any) { res.status(400).json({ success: false, error: err.message }); }
  });

  // ---------- Gallery ----------
  app.get("/api/gallery", async (_req, res, next) => {
    try { res.json((await store.list("gallery_items")).reverse()); } catch (e) { next(e); }
  });
  app.post("/api/gallery", async (req, res) => {
    try {
      const { title, category, media_type, media_url, description, user_name } = req.body;
      const row = await store.insert("gallery_items", {
        title: title || "Nueva Experiencia", category: category || "Domos", media_type: media_type || "image",
        media_url, description: description || "", created_at: sqlTime(now()),
      });
      await audit(user_name || "Admin", "CREAR_GALERIA", "Galeria", String(row.id), `Nueva foto/video agregado a la galería: ${title}`);
      res.json({ success: true, id: row.id });
    } catch (err: any) { res.status(400).json({ error: err.message }); }
  });
  app.delete("/api/gallery/:id", async (req, res) => {
    try { await store.remove("gallery_items", req.params.id); res.json({ success: true }); }
    catch (err: any) { res.status(400).json({ error: err.message }); }
  });

  // ---------- Menu ----------
  app.get("/api/menu", async (_req, res, next) => {
    try { res.json(await store.list("menu_items")); } catch (e) { next(e); }
  });
  // Solo administrador: deja el menú tal como lo aprobó el dueño (platos, fotos, descripciones y precios originales).
  // Borra los platos actuales y carga los del menú aprobado; queda registrado en la auditoría.
  app.post("/api/menu/restore-defaults", async (req, res) => {
    try {
      const existing = await store.list("menu_items");
      for (const r of existing) await store.remove("menu_items", r.id);
      const stamp = sqlTime(now());
      for (const row of SEED.menu_items) await store.set("menu_items", row.id, { ...row, created_at: stamp });
      await store.setCounter("menu_items", Math.max(0, ...SEED.menu_items.map((r) => Number(r.id) || 0)));
      await audit((req as any).adminEmail, "RESTAURAR_MENU", "Menu", "todos", `Menú restaurado al original (${SEED.menu_items.length} platos; se reemplazaron ${existing.length})`);
      res.json({ success: true, items: await store.list("menu_items") });
    } catch (err: any) { res.status(500).json({ error: err.message }); }
  });
  app.post("/api/menu", async (req, res) => {
    try {
      const { item_number, title, title_en, category, description, description_en, preparations, sides, beverage, price, image, images, video_url, badge, user_name } = req.body;
      const row = await store.insert("menu_items", {
        item_number: item_number || 1,
        title,
        title_en: title_en || title,
        category: category || "Almuerzos y Cenas",
        description: description || "",
        description_en: description_en || description || "",
        preparations: jsonOrString(preparations) ?? null,
        sides: jsonOrString(sides) ?? null,
        beverage: beverage || "",
        price: price || 0,
        image: image || "",
        images: jsonOrString(images) ?? null,
        video_url: video_url || null,
        badge: badge || null,
        created_at: sqlTime(now()),
      });
      await audit(user_name || "Admin", "CREAR_PLATO_MENU", "Menu", String(row.id), `Plato/Bebida agregado: ${title}`);
      res.json({ success: true, id: row.id });
    } catch (err: any) { res.status(400).json({ error: err.message }); }
  });
  app.put("/api/menu/:id", async (req, res) => {
    try {
      const { title, category, description, price, image, images, video_url, badge } = req.body;
      const incoming: Record<string, any> = { title, category, description, price, image, images: jsonOrString(images), video_url, badge };
      const patch: Record<string, any> = {};
      for (const [k, v] of Object.entries(incoming)) if (v !== undefined && v !== null) patch[k] = v; // COALESCE
      if (Object.keys(patch).length) await store.update("menu_items", req.params.id, patch);
      res.json({ success: true });
    } catch (err: any) { res.status(400).json({ error: err.message }); }
  });

  // ---------- Testimonials ----------
  app.get("/api/testimonials", async (_req, res, next) => {
    try { res.json((await store.list("testimonials")).reverse()); } catch (e) { next(e); }
  });
  app.post("/api/testimonials", async (req, res) => {
    try {
      const { name, location, dome, rating, date, comment, avatar, image, video_url, user_name } = req.body;
      const row = await store.insert("testimonials", {
        name: name || "Huésped Feliz",
        location: location || "Colombia",
        dome: dome || "Domo Huitaca",
        rating: rating || 5,
        date: date || "Reciente",
        comment,
        avatar: avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
        image: image || null,
        video_url: video_url || null,
        created_at: sqlTime(now()),
      });
      await audit(user_name || "Cliente", "CREAR_TESTIMONIO", "Testimonio", String(row.id), `Testimonio agregado por ${name}`);
      res.json({ success: true, id: row.id });
    } catch (err: any) { res.status(400).json({ error: err.message }); }
  });
  app.put("/api/testimonials/:id", async (req, res) => {
    try {
      const { avatar, image, video_url } = req.body;
      const patch: Record<string, any> = {};
      for (const [k, v] of Object.entries({ avatar, image, video_url })) if (v !== undefined && v !== null) patch[k] = v;
      if (Object.keys(patch).length) await store.update("testimonials", req.params.id, patch);
      res.json({ success: true });
    } catch (err: any) { res.status(400).json({ error: err.message }); }
  });

  // =============================================================================================
  // 2. Maintenance / blocks
  // =============================================================================================
  app.get("/api/maintenance", async (_req, res, next) => {
    try {
      const [blocks, domes] = await Promise.all([store.list("maintenance_blocks"), store.list("domes")]);
      const names = new Map(domes.map((d) => [String(d.id), d.name]));
      const rows = blocks
        .filter((b) => names.has(String(b.dome_id)))
        .map((b) => merge(b, { dome_name: names.get(String(b.dome_id)) }))
        .sort((a, b) => String(b.start_date).localeCompare(String(a.start_date)));
      res.json(rows);
    } catch (e) { next(e); }
  });

  app.post("/api/maintenance", async (req, res) => {
    try {
      const { dome_id, start_date, end_date, reason, user_name } = req.body;
      const domeKey = Number(dome_id);
      const reservations = await store.list("reservations", { where: { dome_id: domeKey } });
      const overlap = reservations.filter((r) => isBlocking(r.status) && r.check_in < end_date && r.check_out > start_date);
      if (overlap.length > 0) {
        return res.status(400).json({ error: "No se puede bloquear el domo: existen reservas confirmadas en ese rango de fechas." });
      }
      const row = await store.insert("maintenance_blocks", {
        dome_id: domeKey, start_date, end_date, reason, created_by: user_name, created_at: sqlTime(now()),
      });
      // Set dome status to Fuera de servicio if maintenance is active now
      const todayStr = now().toISOString().split("T")[0];
      if (start_date <= todayStr && end_date >= todayStr) await store.update("domes", domeKey, { status: "Fuera de servicio" });
      await audit(user_name, "CREAR_BLOQUEO", "Mantenimiento", String(row.id), `Bloqueo de domo ID ${dome_id} del ${start_date} al ${end_date}`);
      res.json({ success: true, id: row.id });
    } catch (err: any) { res.status(400).json({ error: err.message }); }
  });

  app.delete("/api/maintenance/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const { user_name } = req.body || {};
      const block = await store.get("maintenance_blocks", id);
      if (block) {
        await store.remove("maintenance_blocks", id);
        await store.update("domes", block.dome_id, { status: "Disponible" });
        await audit(user_name || "Admin", "ELIMINAR_BLOQUEO", "Mantenimiento", id, `Eliminación de bloqueo para domo ID ${block.dome_id}`);
      }
      res.json({ success: true });
    } catch (err: any) { res.status(400).json({ error: err.message }); }
  });

  // =============================================================================================
  // 3. Availability
  // =============================================================================================
  app.get("/api/availability", async (req, res, next) => {
    try {
      const { checkIn, checkOut, type } = req.query;
      if (!checkIn) return res.status(400).json({ error: "Debe proporcionar checkIn y checkOut" });
      const strCheckIn = String(checkIn);
      // Day pass: one day (type=pasadia, or no / same check-out date).
      const isDayPass = type === "pasadia" || !checkOut || String(checkOut) <= strCheckIn;
      if (!isDayPass && !checkOut) return res.status(400).json({ error: "Debe proporcionar checkIn y checkOut" });
      const strCheckOut = isDayPass ? plusDays(strCheckIn, 1) : String(checkOut);
      const wanted = occupancy(isDayPass ? "pasadia" : "estadia", strCheckIn, strCheckOut);

      const domes = (await store.list("domes")).filter((d) => d.status !== "Fuera de servicio");
      // Reservations leaving on the check-in day still count (a stay leaves at 11 a.m., a day pass starts at 8 a.m.).
      const [reservations, blocks] = await Promise.all([
        store.list("reservations", { gt: { field: "check_out", value: dayBefore(strCheckIn) } }),
        store.list("maintenance_blocks", { gt: { field: "end_date", value: strCheckIn } }),
      ]);

      res.json(domes.map((dome) => {
        const clashing = reservations.filter((r) =>
          Number(r.dome_id) === Number(dome.id) && isBlocking(r.status) && clashes(r, wanted));
        const reservationOverlap = clashing.length;
        // Say why when the only clash is a day pass, so the guest understands the dome is busy that day.
        const busyReason = clashing.length > 0 && clashing.every(isDayPassRow) ? "Pasadía ese día" : "Reservado";
        const maintenanceOverlap = blocks.filter((b) =>
          Number(b.dome_id) === Number(dome.id) && b.start_date < strCheckOut).length;
        const isAvailable = reservationOverlap === 0 && maintenanceOverlap === 0 && dome.status === "Disponible";
        return {
          ...dome,
          max_guests: maxGuestsOf(dome),
          isAvailable,
          reason: !isAvailable
            ? (dome.status === "Fuera de servicio" ? "Fuera de servicio" : (maintenanceOverlap > 0 ? "Mantenimiento" : busyReason))
            : "Disponible",
        };
      }));
    } catch (e) { next(e); }
  });

  // =============================================================================================
  // 4. Reservations
  // =============================================================================================
  const customerFor = async (customerId: any) => (customerId === undefined ? null : store.get("customers", customerId));

  // Customer account: the logged-in guest's own reservations (matched by verified email).
  // Datos del cliente con sesión para autorrellenar la reserva (solo su propio registro).
  app.get("/api/my/profile", requireCustomer, async (req, res, next) => {
    try {
      const email = (req as any).customerEmail as string;
      const customers = await store.list("customers", { where: { email_norm: email } });
      const latest = customers.sort((a, b) => Number(b.id) - Number(a.id))[0];
      if (!latest) return res.json({ found: false });
      res.json({
        found: true,
        name: latest.name || "",
        email: latest.email || email,
        phone: latest.phone || "",
        whatsapp: latest.whatsapp || "",
        document_id: latest.document_id || "",
      });
    } catch (e) { next(e); }
  });

  app.get("/api/my/reservations", requireCustomer, async (req, res, next) => {
    try {
      const email = (req as any).customerEmail as string;
      const customers = await store.list("customers", { where: { email_norm: email } });
      const domes = new Map((await store.list("domes")).map((d) => [String(d.id), d.name]));
      const rows: any[] = [];
      for (const c of customers) {
        for (const r of await store.list("reservations", { where: { customer_id: c.id as number } })) {
          rows.push({
            reservation_code: r.reservation_code, check_in: r.check_in, check_out: r.check_out, guests: r.guests,
            status: r.status, payment_status: r.payment_status, total_amount: r.total_amount, amount_paid: r.amount_paid,
            amount_pending: r.amount_pending, created_at: r.created_at, dome_name: domes.get(String(r.dome_id)),
          });
        }
      }
      rows.sort((a, b) => String(b.check_in).localeCompare(String(a.check_in)));
      res.json(rows);
    } catch (e) { next(e); }
  });

  /** Reservations with this code whose customer matches the email or phone typed by the guest. */
  async function findGuestRows(code: string, contact: string) {
    const contactEmail = contact.toLowerCase();
    const contactDigits = contact.replace(/\D/g, "");
    const reservations = await store.list("reservations", { where: { reservation_code: code.toUpperCase() } });
    const out: { r: Row; c: Row; dome?: Row }[] = [];
    for (const r of reservations) {
      const c = await customerFor(r.customer_id);
      if (!c) continue;
      const emailOk = !!c.email && String(c.email).trim().toLowerCase() === contactEmail;
      const phoneOk = contactDigits.length >= 7 && [c.phone, c.whatsapp].some((p) => p && String(p).replace(/\D/g, "") === contactDigits);
      if (emailOk || phoneOk) out.push({ r, c, dome: (await store.get("domes", r.dome_id)) || undefined });
    }
    return out;
  }

  // Public lookup for a guest: needs the exact reservation code AND the email or phone used to book.
  // Returns only the fields the guest needs (no notes, documents or other customers' data).
  app.get("/api/reservations/lookup", async (req, res, next) => {
    try {
      const code = String(req.query.code || "").trim().toUpperCase();
      const contact = String(req.query.contact || "").trim();
      if (!code || !contact) return res.status(400).json({ error: "Escribe el código de reserva y tu correo o teléfono." });
      const matches = await findGuestRows(code, contact);
      res.json(matches.map(({ r, dome }) => ({
        id: r.id, reservation_code: r.reservation_code, check_in: r.check_in, check_out: r.check_out, guests: r.guests,
        status: r.status, payment_status: r.payment_status, total_amount: r.total_amount, amount_pending: r.amount_pending,
        created_at: r.created_at, dome_name: dome?.name,
      })));
    } catch (e) { next(e); }
  });

  // =============================================================================================
  // "Voy en camino": el huésped comparte su ubicación el día de llegada (con su permiso expreso)
  // y el equipo ve cuánto le falta. Se guarda solo la última ubicación; se borra al llegar.
  // =============================================================================================
  const TRIP_ENDED = ["Cancelada", "No show", "Completada", "Check-out", "Hospedado", "Check-in"];

  async function glampingLocation(): Promise<LatLng | null> {
    const rows = await store.list("settings");
    const get = (k: string) => rows.find((r) => String(r.key) === k)?.value;
    return validLatLng(get("glamping_lat"), get("glamping_lng"));
  }

  app.post("/api/trip", async (req, res, next) => {
    try {
      const code = String(req.body?.code || "").trim().toUpperCase();
      const contact = String(req.body?.contact || "").trim();
      const action = String(req.body?.action || "update");
      if (!code || !contact) return res.status(400).json({ error: "Escribe el código de reserva y tu correo o teléfono." });
      if (!["start", "update", "stop"].includes(action)) return res.status(400).json({ error: "Acción no válida." });

      const match = (await findGuestRows(code, contact)).find(({ r }) => !["Cancelada", "No show"].includes(r.status));
      if (!match) return res.status(404).json({ error: "No encontramos una reserva activa con ese código y ese correo o teléfono." });
      const r = match.r;

      if (action === "stop") {
        await store.update("reservations", r.id, { ...CLEARED_TRIP_LOCATION, trip_status: "detenido", trip_updated_at: now().toISOString() });
        return res.json({ status: "detenido" });
      }

      // Solo el día de llegada (o la noche anterior) y mientras el huésped no haya llegado.
      const today = now().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
      const dayBefore = new Date(`${r.check_in}T00:00:00Z`);
      dayBefore.setUTCDate(dayBefore.getUTCDate() - 1);
      if (today < dayBefore.toISOString().slice(0, 10) || today > r.check_in) {
        return res.status(400).json({ error: `"Voy en camino" se activa el día de tu llegada (${r.check_in}).` });
      }
      if (TRIP_ENDED.includes(r.status)) {
        return res.status(400).json({ error: "Esta reserva ya registró la llegada. ¡Bienvenido!" });
      }
      if (action === "start" && req.body?.consent !== true) {
        return res.status(400).json({ error: "Para compartir tu ubicación necesitamos tu autorización." });
      }
      if (action === "update" && !r.trip_consent_at) {
        return res.status(400).json({ error: "Primero toca \"Voy en camino\" y autoriza compartir tu ubicación." });
      }
      const pos = validLatLng(req.body?.lat, req.body?.lng);
      if (!pos) return res.status(400).json({ error: "No recibimos una ubicación válida." });
      const accuracy = Math.max(0, Math.min(100000, Math.round(Number(req.body?.accuracy) || 0)));

      // Tiempo de llegada: Google (si hay llave y no se consultó hace menos de 2 min) o estimación por distancia.
      const dest = await glampingLocation();
      let eta: Eta = { minutes: null, distance_km: null, source: "sin_destino" };
      let arrived = false;
      if (dest) {
        arrived = haversineKm(pos, dest) <= ARRIVAL_KM;
        const lastGoogle = r.trip_google_at ? Date.parse(r.trip_google_at) : 0;
        const key = env.GOOGLE_MAPS_API_KEY;
        const fromGoogle = key && !arrived && now().getTime() - lastGoogle >= GOOGLE_MIN_INTERVAL_MS
          ? await googleEta(pos, dest, key)
          : null;
        eta = arrived ? { minutes: 0, distance_km: 0, source: "estimado" } : (fromGoogle || estimateEta(pos, dest));
      }

      const stamp = now().toISOString();
      const patch: Record<string, any> = {
        trip_status: arrived ? "llego" : "en_camino",
        trip_updated_at: stamp,
        trip_eta_min: eta.minutes,
        trip_distance_km: eta.distance_km,
        trip_eta_source: eta.source,
        ...(arrived ? CLEARED_TRIP_LOCATION : { trip_lat: pos.lat, trip_lng: pos.lng, trip_accuracy: accuracy }),
      };
      if (eta.source === "google") patch.trip_google_at = stamp;
      if (action === "start") {
        patch.trip_consent_at = stamp;
        if (!r.trip_started_at || r.trip_status !== "en_camino") patch.trip_started_at = stamp;
      }
      await store.update("reservations", r.id, patch);
      if (action === "start") {
        await audit(String(match.c.name || "Huésped"), "VOY_EN_CAMINO", "Reserva", String(r.reservation_code), "El huésped activó \"Voy en camino\"");
      }
      res.json({
        status: patch.trip_status,
        eta_min: eta.minutes,
        distance_km: eta.distance_km,
        eta_source: eta.source,
        dome_name: match.dome?.name,
        check_in: r.check_in,
      });
    } catch (e) { next(e); }
  });

  // Solo equipo: dónde queda el glamping (para calcular cuánto le falta a cada huésped).
  app.get("/api/trip/destination", async (_req, res, next) => {
    try { res.json(await glampingLocation()); } catch (e) { next(e); }
  });
  app.put("/api/trip/destination", async (req, res) => {
    try {
      const pos = validLatLng(req.body?.lat, req.body?.lng);
      if (!pos) return res.status(400).json({ error: "Coordenadas no válidas." });
      await store.set("settings", "glamping_lat", { id: "glamping_lat", key: "glamping_lat", value: String(pos.lat) });
      await store.set("settings", "glamping_lng", { id: "glamping_lng", key: "glamping_lng", value: String(pos.lng) });
      await audit(req.body?.user_name || "Admin", "UBICACION_GLAMPING", "Configuracion", "glamping", `Ubicación del glamping: ${pos.lat}, ${pos.lng}`);
      res.json({ success: true, ...pos });
    } catch (err: any) { res.status(400).json({ error: err.message }); }
  });

  // Privacy self-service (Ley 1581 de 2012). The guest proves who they are with the reservation code AND the
  // email or phone used to book. Attempts are rate-limited per IP (per server instance) to make guessing impractical.
  const privacyAttempts = new Map<string, { count: number; resetAt: number }>();
  function privacyRateLimited(req: express.Request): boolean {
    const ip = String(req.ip || req.socket.remoteAddress || "unknown");
    const t = Date.now();
    const entry = privacyAttempts.get(ip);
    if (!entry || entry.resetAt < t) {
      privacyAttempts.set(ip, { count: 1, resetAt: t + 15 * 60 * 1000 });
      return false;
    }
    entry.count += 1;
    return entry.count > 10;
  }

  // Download what we hold about the guest's matching reservations (right of access).
  app.get("/api/privacy/export", async (req, res, next) => {
    try {
      if (privacyRateLimited(req)) return res.status(429).json({ error: "Demasiados intentos. Intenta de nuevo en 15 minutos." });
      const code = String(req.query.code || "").trim();
      const contact = String(req.query.contact || "").trim();
      if (!code || !contact) return res.status(400).json({ error: "Escribe el código de reserva y tu correo o teléfono." });
      const rows = await findGuestRows(code, contact);
      if (rows.length === 0) return res.status(404).json({ error: "No encontramos una reserva con esos datos." });
      const first = rows[0].c;
      const reservations = [];
      for (const { r, dome } of rows) {
        const payments = (await store.list("payments", { where: { reservation_id: r.id as number } }))
          .map(({ amount, method, status, created_at }) => ({ amount, method, status, created_at }));
        reservations.push({
          reservation_code: r.reservation_code, dome: dome?.name, check_in: r.check_in, check_out: r.check_out, guests: r.guests,
          status: r.status, payment_status: r.payment_status, total_amount: r.total_amount, amount_paid: r.amount_paid,
          created_at: r.created_at, terms_accepted_at: r.terms_accepted_at, terms_version: r.terms_version, notes: r.notes, payments,
        });
      }
      res.setHeader("Content-Disposition", 'attachment; filename="mis-datos-eco-glamping.json"');
      res.json({
        exported_at: now().toISOString(),
        customer: {
          name: first.name, phone: first.phone, whatsapp: first.whatsapp, email: first.email,
          document_id: first.document_id, notes: first.notes, marketing_consent: !!first.marketing_consent,
        },
        reservations,
      });
    } catch (e) { next(e); }
  });

  // Delete personal data (right of erasure). Personal fields are removed; reservation amounts and dates are kept
  // because commercial and tax law requires keeping accounting records for a number of years.
  app.post("/api/privacy/delete", async (req, res, next) => {
    try {
      if (privacyRateLimited(req)) return res.status(429).json({ error: "Demasiados intentos. Intenta de nuevo en 15 minutos." });
      const { code, contact, confirm } = req.body || {};
      if (confirm !== true) return res.status(400).json({ error: "Confirma que quieres eliminar tus datos personales." });
      const rows = await findGuestRows(String(code || "").trim(), String(contact || "").trim());
      if (rows.length === 0) return res.status(404).json({ error: "No encontramos una reserva con esos datos." });
      const customerIds = [...new Set(rows.map(({ c }) => c.id))];
      const stamp = now().toISOString();
      try {
        await store.transaction(async (tx) => {
          for (const id of customerIds) {
            tx.update("customers", id, {
              name: "Cliente anonimizado", phone: "", whatsapp: "", email: "", email_norm: "", document_id: "",
              notes: "", marketing_consent: 0, marketing_consent_at: null, anonymized_at: stamp,
            });
          }
          for (const { r } of rows) {
            // The saved booking detail repeats the guest's name, phone and email: clear it too (amounts and dates stay).
            const det = parseDetails(r.details);
            tx.update("reservations", r.id, {
              notes: "",
              ...CLEARED_TRIP_LOCATION,
              ...(det ? { details: JSON.stringify({ ...det, customer: {}, customer_notes: "" }) } : {}),
            });
          }
        });
      } catch (err) {
        console.error("Privacy delete error:", err);
        return res.status(500).json({ error: "No se pudo completar la eliminación. Escríbenos al correo de contacto." });
      }
      await audit("Cliente", "ANONIMIZAR_DATOS", "Cliente", customerIds.join(","), "Eliminación de datos personales solicitada por el titular");
      res.json({ success: true, message: "Tus datos personales fueron eliminados. Los montos y fechas de reserva se conservan por obligación contable y tributaria." });
    } catch (e) { next(e); }
  });

  app.get("/api/reservations", async (_req, res, next) => {
    try {
      const [reservations, customers, domes] = await Promise.all([store.list("reservations"), store.list("customers"), store.list("domes")]);
      // Privacidad: una ubicación de "Voy en camino" sin actualizar en 12 horas se borra.
      const cutoff = now().getTime() - TRIP_EXPIRE_MS;
      for (const r of reservations) {
        if (r.trip_lat != null && Date.parse(r.trip_updated_at || "") < cutoff) {
          Object.assign(r, CLEARED_TRIP_LOCATION, { trip_status: "detenido" });
          await store.update("reservations", r.id, { ...CLEARED_TRIP_LOCATION, trip_status: "detenido" });
        }
      }
      const cMap = new Map(customers.map((c) => [String(c.id), c]));
      const dMap = new Map(domes.map((d) => [String(d.id), d]));
      const rows = reservations
        .filter((r) => cMap.has(String(r.customer_id)) && dMap.has(String(r.dome_id)))
        .map((r) => {
          const c = cMap.get(String(r.customer_id))!;
          const d = dMap.get(String(r.dome_id))!;
          return merge(r, { customer_name: c.name, customer_phone: c.phone, customer_email: c.email, customer_whatsapp: c.whatsapp, dome_name: d.name, dome_code: d.code });
        })
        .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
      res.json(rows);
    } catch (e) { next(e); }
  });

  app.post("/api/reservations", async (req, res) => {
    const { customer, dome_id, check_in, guests, notes, user_name, promo_code, seller_code, bbq_zone, booking_type, pets, addons, food_items, decor_message, decor_occasion, decor_recipient, services } = req.body || {};
    const isDayPass = booking_type === "pasadia";
    let check_out: string = req.body?.check_out;
    if (isDayPass && check_in) {
      // Day pass: one day, stored with the next day as checkout so it blocks the dome for that date
      check_out = new Date(new Date(`${check_in}T00:00:00Z`).getTime() + 86400000).toISOString().split("T")[0];
    }

    if (!customer || !customer.name || !dome_id || !check_in || !check_out) {
      return res.status(400).json({ error: "Faltan datos obligatorios para crear la reserva." });
    }

    // The guest must accept the terms and confirm they are an adult (both boxes are unchecked by default in the form).
    if (!req.body.consent || req.body.consent.terms !== true || req.body.consent.age !== true) {
      return res.status(400).json({ error: "Debes aceptar los términos y condiciones y confirmar que eres mayor de 18 años." });
    }
    const nowIso = now().toISOString();
    const stamp = sqlTime(now());
    const marketingOk = req.body.consent.marketing === true ? 1 : 0;
    // Todo lo que el huésped eligió (masajes, extras, comida, mascotas...) para que administración lo vea.
    // Es un resumen para el equipo: los precios siguen calculándose en el servidor.
    const serviceLines: string[] = Array.isArray(services)
      ? services.slice(0, 40).map((s) => String(s).replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 200)).filter(Boolean)
      : [];

    // Validate dates format AAAA-MM-DD
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(check_in) || !dateRegex.test(check_out)) {
      return res.status(400).json({ error: "Las fechas deben tener el formato AAAA-MM-DD." });
    }
    const inDate = new Date(`${check_in}T00:00:00Z`);
    const outDate = new Date(`${check_out}T00:00:00Z`);
    if (isNaN(inDate.getTime()) || isNaN(outDate.getTime()) || check_out <= check_in) {
      return res.status(400).json({ error: "La fecha de salida debe ser posterior a la fecha de entrada." });
    }
    const diffMs = outDate.getTime() - inDate.getTime();
    const nights = isDayPass ? 1 : Math.round(diffMs / (1000 * 60 * 60 * 24));
    if (nights <= 0) return res.status(400).json({ error: "El rango de fechas debe tener al menos una noche." });
    // No bookings in the past (Colombia time).
    const todayBogota = now().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
    if (check_in < todayBogota) return res.status(400).json({ error: "La fecha de entrada no puede ser anterior a hoy." });
    // Day pass: Monday to Thursday only; a holiday (for example a holiday Monday) counts as weekend.
    if (isDayPass && !isWeekdayDate(check_in)) {
      return res.status(400).json({ error: `El pasadía es solo de lunes a jueves (${DAYPASS_HOURS_LABEL}) y no aplica en festivos. Elige otra fecha.` });
    }
    // Decoration: occasion, recipient name and message are required.
    const hasDecor = !!(addons?.decorVip || addons?.decorBasic);
    const decorOccasion = hasDecor ? DECOR_OCCASIONS[String(decor_occasion || "")] : undefined;
    const decorRecipient = hasDecor ? clipText(decor_recipient, 80) : "";
    const decorMessage = hasDecor ? clipText(decor_message, 300) : "";
    if (hasDecor && (!decorOccasion || !decorRecipient || !decorMessage)) {
      return res.status(400).json({ error: "Para la decoración elige la ocasión y escribe el nombre de quien recibe y el mensaje." });
    }

    try {
      // One transaction: availability check, price, customer and reservation are saved together or not at all.
      const outcome = await store.transaction(async (tx) => {
        // 1. Check if dome exists and is available
        const dome = await tx.get("domes", dome_id);
        if (!dome || dome.status === "Fuera de servicio") {
          return { status: 400, error: "El domo seleccionado no está disponible o se encuentra fuera de servicio." };
        }
        const numGuests = Number(guests) || 1;
        if (numGuests > maxGuestsOf(dome)) {
          return { status: 400, error: `El número de huéspedes (${numGuests}) supera la capacidad máxima del domo (${maxGuestsOf(dome)}).` };
        }

        // Server-calculated total. The client total is ignored; every price comes from the database or the tables below.
        const basePrice = isDayPass ? 250000 : Number(dome.price_per_night) * nights;
        const extraPersonsFee = Math.max(0, numGuests - Number(dome.capacity || 2)) * 70000 * (isDayPass ? 1 : nights);
        const petCount = pets ? Math.max(0, Math.min(10, Number(pets) || 0)) : 0;
        const petsFee = petCount * 30000;
        const addonPrices: Record<string, number> = { bonoTime: 50000 };
        const decorFee = addons?.decorVip ? 150000 : (addons?.decorBasic ? 75000 : 0);
        // Masaje: solo en pareja, con preferencia de masajista. "coupleMassage" se acepta por compatibilidad.
        const massageType: "pareja" | null = addons?.massage?.type === "pareja" || addons?.coupleMassage ? "pareja" : null;
        const therapist = ["mujer", "hombre"].includes(addons?.massage?.therapist) ? addons.massage.therapist as "mujer" | "hombre" : "indiferente";
        const massageFee = massageType ? MASSAGE_PRICES[massageType] : 0;
        const addonsFee = (addons?.bonoTime ? addonPrices.bonoTime : 0) + decorFee + massageFee;
        // Only room, extra guests, pets and add-ons get the discount
        const serverTotal = basePrice + extraPersonsFee + petsFee + addonsFee;
        const discount = await computeDiscount(tx, check_in, serverTotal, promo_code);
        // Un código de vendedor mal escrito nunca frena la reserva: queda anotado para que administración lo revise.
        const sale = await findSeller(tx, seller_code);
        // Food from the menu: priced from the database, not discounted
        let foodFee = 0;
        const foodDetails: { name: string; qty: number; unit_price: number; subtotal: number; meat: string; preparation: string; side: string }[] = [];
        if (!bbq_zone && Array.isArray(food_items)) {
          for (const item of food_items) {
            const qty = Math.max(0, Math.min(50, Number(item?.qty) || 0));
            if (!qty) continue;
            const row = await tx.get("menu_items", Number(item?.id));
            if (row) {
              const subtotal = Number(row.price || 0) * qty;
              foodFee += subtotal;
              // Choices come from the guest; the name and price come from the database.
              foodDetails.push({
                name: String(row.title),
                qty,
                unit_price: Number(row.price || 0),
                subtotal,
                meat: clipText(item?.meat, 60),
                preparation: clipText(item?.preparation, 60),
                side: clipText(item?.side, 60),
              });
            }
          }
        }
        // Zona BBQ fee ($20.000) when the guest brings their own food; not discounted
        const bbqFee = bbq_zone ? 20000 : 0;
        const finalTotal = serverTotal - discount.amount + foodFee + bbqFee;
        const discountNote = discount.amount > 0
          ? `Descuento ${discount.percent}% (-$${discount.amount})${promo_code ? ` código ${String(promo_code).trim().toUpperCase()}` : ""}. `
          : "";
        const addonList: { name: string; price: number }[] = [
          ...(addons?.bonoTime ? [{ name: "Bono de tiempo", price: 50000 }] : []),
          ...(addons?.decorVip ? [{ name: "Decoración VIP", price: 150000 }] : (addons?.decorBasic ? [{ name: "Decoración básica", price: 75000 }] : [])),
          ...(massageType ? [{
            name: `Masaje en pareja (2 personas) · ${
              therapist === "mujer" ? "masajista mujer" : therapist === "hombre" ? "masajista hombre" : "masajista sin preferencia"}`,
            price: massageFee,
          }] : []),
        ];
        // Full booking detail, stored with the reservation so the admin panel and WhatsApp show exactly what was ordered.
        const bookingDetails: BookingDetails & Record<string, unknown> = {
          booking_type: isDayPass ? `Pasadía (${DAYPASS_HOURS_LABEL})` : "Hospedaje",
          dome_name: dome.name,
          dome_capacity: dome.capacity,
          check_in,
          check_out,
          nights,
          guests: numGuests,
          base_price: basePrice,
          extra_guests_fee: extraPersonsFee,
          pets: petCount,
          pets_fee: petsFee,
          addons: addonList,
          addons_fee: addonsFee,
          decor_occasion: decorOccasion || "",
          decor_recipient: decorRecipient,
          decor_message: decorMessage,
          bbq_zone: !!bbq_zone,
          bbq_fee: bbqFee,
          food: foodDetails,
          food_fee: foodFee,
          promo_code: promo_code ? String(promo_code).trim().toUpperCase() : "",
          seller_code: sale.code,
          seller_name: sale.seller ? String(sale.seller.name) : "",
          discount_percent: discount.percent,
          weekday_percent: discount.weekdayPct,
          promo_percent: discount.promoPct,
          discount_amount: discount.amount,
          total: finalTotal,
          deposit_percent: DEPOSIT_PERCENT,
          deposit_min: depositFor(finalTotal),
          payment_method: PAYMENT_METHODS.includes(req.body?.payment_method) ? req.body.payment_method : "Nequi",
          customer_notes: clipText(notes, 1000),
          customer: {
            name: clipText(customer.name, 120),
            document_id: clipText(customer.document_id, 40),
            phone: clipText(customer.phone, 40),
            whatsapp: clipText(customer.whatsapp, 40),
            email: clipText(customer.email, 120),
          },
        };

        // 2. Check for overlapping reservations: check_in < existingCheckOut AND check_out > existingCheckIn
        const domeKey = Number(dome.id);
        const sameDome = await tx.list("reservations", { where: { dome_id: domeKey } });
        const wanted = occupancy(isDayPass ? "pasadia" : "estadia", check_in, check_out);
        if (sameDome.some((r) => isBlocking(r.status) && clashes(r, wanted))) {
          return { status: 409, error: isDayPass
            ? "Este domo no está libre ese día (tiene una estadía o un pasadía ese día). Elige otro domo u otra fecha."
            : "Este domo ya no está disponible para las fechas seleccionadas (puede tener un pasadía ese día). Elige otro domo o cambia las fechas." };
        }

        // 3. Check maintenance blocks
        const blocks = await tx.list("maintenance_blocks", { where: { dome_id: domeKey } });
        if (blocks.some((b) => b.start_date < check_out && b.end_date > check_in)) {
          return { status: 409, error: "El domo se encuentra bajo mantenimiento programado para estas fechas." };
        }

        // 4. Find or create customer
        const email = (customer.email || "").trim();
        const phone = (customer.phone || "").trim();
        const found: Row[] = [];
        if (email) found.push(...(await tx.list("customers", { where: { email_norm: email.toLowerCase() } })));
        if (phone) found.push(...(await tx.list("customers", { where: { phone } })));
        found.sort((a, b) => Number(a.id) - Number(b.id));
        const existing = found[0];

        let customerId: number;
        if (existing) {
          customerId = Number(existing.id);
          const updatedPhone = phone || existing.phone;
          const updatedEmail = email || existing.email || "";
          tx.update("customers", customerId, {
            name: customer.name?.trim() || existing.name,
            phone: updatedPhone,
            whatsapp: customer.whatsapp?.trim() || existing.whatsapp || updatedPhone,
            email: updatedEmail,
            email_norm: updatedEmail.toLowerCase(),
            document_id: customer.document_id?.trim() || existing.document_id || "",
            marketing_consent: marketingOk,
            marketing_consent_at: marketingOk ? nowIso : null,
          });
        } else {
          const created = await tx.insert("customers", {
            name: customer.name?.trim() || "",
            phone,
            whatsapp: customer.whatsapp?.trim() || phone,
            email,
            email_norm: email.toLowerCase(),
            document_id: customer.document_id?.trim() || "",
            notes: customer.notes?.trim() || "",
            marketing_consent: marketingOk,
            marketing_consent_at: marketingOk ? nowIso : null,
            anonymized_at: null,
            created_at: stamp,
          });
          customerId = Number(created.id);
        }

        // 5. Generate a unique reservation code (4 digits; 6 digits if the short ones are taken)
        let code = "";
        for (let attempt = 0; attempt < 30; attempt++) {
          const candidate = attempt < 25
            ? "EGC-" + Math.floor(1000 + Math.random() * 9000)
            : "EGC-" + Math.floor(100000 + Math.random() * 900000);
          if ((await tx.list("reservations", { where: { reservation_code: candidate } })).length === 0) { code = candidate; break; }
        }
        if (!code) throw new Error("No se pudo generar un código de reserva único.");

        // 6. Insert reservation with server calculated total
        const reservation = await tx.insert("reservations", {
          reservation_code: code,
          customer_id: customerId,
          dome_id: domeKey,
          booking_type: isDayPass ? "pasadia" : "estadia",
          check_in,
          check_out,
          guests: numGuests,
          status: "Pendiente",
          payment_status: "Pendiente",
          total_amount: finalTotal,
          amount_paid: 0,
          amount_pending: finalTotal,
          notes: discountNote + (notes || ""),
          created_at: stamp,
          updated_at: stamp,
          created_by: user_name || customer.name || "Portal Web",
          seller_id: sale.seller ? sale.seller.id : null,
          seller_percent: sale.seller ? SELLER_COMMISSION_PERCENT : 0,
          seller_code: sale.code,
          seller_name: sale.seller ? String(sale.seller.name) : "",
          updated_by: null,
          terms_accepted_at: nowIso,
          terms_version: LEGAL_TERMS_VERSION,
          age_confirmed_at: nowIso,
          details: JSON.stringify(bookingDetails),
        });
        return { ok: true as const, code, id: reservation.id, finalTotal, customerId, domeKey };
      });

      if (!("ok" in outcome)) return res.status(outcome.status).json({ error: outcome.error });
      const done = outcome as { ok: true; code: string; id: number | string; finalTotal: number; customerId: number; domeKey: number };

      await audit(user_name || customer.name || "Cliente", "CREAR_RESERVA", "Reserva", done.code,
        `Reserva creada para Domo ID ${dome_id} (${check_in} al ${check_out}) por $${done.finalTotal}`);
      try {
        const domeRow = (await store.list("domes")).find((d) => Number(d.id) === Number(dome_id));
        await notifyReservation(process.env, {
          code: done.code, domeName: String(domeRow?.name || `Domo ${dome_id}`), checkIn: check_in, checkOut: check_out,
          guests: Number(guests) || 0, total: done.finalTotal, customerName: String(customer.name || ""),
          customerEmail: customer.email, customerPhone: customer.phone, services: serviceLines,
        });
      } catch (err) { console.error("[notify]", err); }
      // The guest gets the same text the admin panel shows (for the WhatsApp button). A failure here never undoes the booking.
      let summary = "";
      try {
        const saved = await store.get("reservations", done.id);
        if (saved) {
          summary = buildBookingSummary({
            reservation: saved,
            details: parseDetails(saved.details),
            customer: await store.get("customers", done.customerId),
            dome: await store.get("domes", done.domeKey),
          });
        }
      } catch (err) { console.error("[summary]", err); }
      res.json({ success: true, reservation_code: done.code, reservation_id: done.id, summary });
    } catch (err: any) {
      console.error("Reservation transaction error:", err);
      res.status(500).json({ error: "Error interno procesando la reserva: " + err.message });
    }
  });

  // Admin only (every /api route that is not public requires an admin): the full booking as text.
  app.get("/api/reservations/:id/summary", async (req, res, next) => {
    try {
      const reservation = await store.get("reservations", req.params.id);
      if (!reservation) return res.status(404).json({ error: "Reserva no encontrada." });
      const [customer, dome] = await Promise.all([
        store.get("customers", reservation.customer_id),
        store.get("domes", reservation.dome_id),
      ]);
      res.type("text/plain; charset=utf-8").send(buildBookingSummary({
        reservation, details: parseDetails(reservation.details), customer, dome,
      }));
    } catch (err) { next(err); }
  });

  app.put("/api/reservations/:id/status", async (req, res) => {
    try {
      const { id } = req.params;
      const { status, payment_status, user_name } = req.body;
      const patch: Record<string, any> = { updated_at: sqlTime(now()) };
      // Confirmar es lo que bloquea el domo: no se puede confirmar si otra reserva confirmada
      // o un mantenimiento ya ocupa esas fechas en el mismo domo.
      if (status && isBlocking(status)) {
        const current = await store.get("reservations", id);
        if (current && !isBlocking(current.status)) {
          const domeKey = Number(current.dome_id);
          const [sameDome, blocks] = await Promise.all([
            store.list("reservations", { where: { dome_id: domeKey } }),
            store.list("maintenance_blocks", { where: { dome_id: domeKey } }),
          ]);
          const wanted = rowOccupancy(current);
          const clash = sameDome.find((r) => String(r.id) !== String(current.id) && isBlocking(r.status) && clashes(r, wanted));
          if (clash) {
            return res.status(409).json({ error: `No se puede confirmar: el domo ya tiene la reserva confirmada ${clash.reservation_code} en esas fechas.` });
          }
          if (blocks.some((b) => b.start_date < current.check_out && b.end_date > current.check_in)) {
            return res.status(409).json({ error: "No se puede confirmar: el domo está en mantenimiento en esas fechas." });
          }
        }
      }
      if (status) patch.status = status;
      // Al llegar (check-in) o si la reserva termina, se borra la ubicación del huésped.
      if (status && TRIP_ENDED.includes(status)) {
        Object.assign(patch, CLEARED_TRIP_LOCATION);
        if (["Hospedado", "Check-in"].includes(status)) patch.trip_status = "llego";
      }
      if (payment_status) patch.payment_status = payment_status;
      if (user_name) patch.updated_by = user_name;
      await store.update("reservations", id, patch);
      await audit(user_name || "Admin", "ACTUALIZAR_ESTADO_RESERVA", "Reserva", id, `Nuevo estado: ${status || "N/A"}, Pago: ${payment_status || "N/A"}`);
      res.json({ success: true });
    } catch (err: any) { res.status(400).json({ error: err.message }); }
  });

  app.delete("/api/reservations/:id", async (req, res) => {
    try {
      const { id } = req.params;
      const { user_name } = req.body || {};
      await store.update("reservations", id, { status: "Cancelada", updated_by: user_name || "Admin" });
      await audit(user_name || "Admin", "CANCELAR_RESERVA", "Reserva", id, "Reserva cancelada");
      res.json({ success: true });
    } catch (err: any) { res.status(400).json({ error: err.message }); }
  });

  // =============================================================================================
  // 5. Payments
  // =============================================================================================
  app.get("/api/payments", async (_req, res, next) => {
    try {
      const [payments, reservations, customers] = await Promise.all([store.list("payments"), store.list("reservations"), store.list("customers")]);
      const rMap = new Map(reservations.map((r) => [String(r.id), r]));
      const cMap = new Map(customers.map((c) => [String(c.id), c]));
      const rows = payments
        .map((p) => {
          const r = rMap.get(String(p.reservation_id));
          const c = r ? cMap.get(String(r.customer_id)) : undefined;
          return r && c ? { ...p, reservation_code: r.reservation_code, customer_name: c.name } : null;
        })
        .filter(Boolean)
        .sort((a: any, b: any) => String(b.created_at).localeCompare(String(a.created_at)));
      res.json(rows);
    } catch (e) { next(e); }
  });

  app.post("/api/payments", async (req, res) => {
    try {
      const { reservation_id, amount, method, user_name } = req.body;
      // Validate the payment: positive amount, reservation exists, and not more than what is pending
      const payAmount = Number(amount);
      if (!reservation_id || !Number.isFinite(payAmount) || payAmount <= 0) {
        return res.status(400).json({ error: "El monto del pago debe ser mayor a cero." });
      }
      const outcome = await store.transaction(async (tx) => {
        const existing = await tx.get("reservations", reservation_id);
        if (!existing) return { status: 404, error: "La reserva no existe." };
        const pendingNow = Math.max(0, (existing.total_amount || 0) - (existing.amount_paid || 0));
        if (payAmount > pendingNow + 0.5) return { status: 400, error: `El pago supera el saldo pendiente ($${pendingNow}).` };

        await tx.insert("payments", {
          reservation_id: Number(existing.id), amount, method, status: "Aprobado", recorded_by: user_name || "Admin", created_at: sqlTime(now()),
        });
        const newPaid = (existing.amount_paid || 0) + payAmount;
        const newPending = Math.max(0, existing.total_amount - newPaid);
        const newPayStatus = newPending === 0 ? "Pagado" : (newPaid > 0 ? "Parcial" : "Pendiente");
        tx.update("reservations", existing.id, { amount_paid: newPaid, amount_pending: newPending, payment_status: newPayStatus });
        return { ok: true as const };
      });
      if (!("ok" in outcome)) return res.status(outcome.status).json({ error: outcome.error });
      await audit(user_name || "Admin", "REGISTRAR_PAGO", "Pago", String(reservation_id), `Pago registrado por $${amount} (${method})`);
      res.json({ success: true });
    } catch (err: any) { res.status(400).json({ error: err.message }); }
  });

  // =============================================================================================
  // 6. Customers CRM
  // =============================================================================================
  app.get("/api/customers", async (_req, res, next) => {
    try {
      const [customers, reservations] = await Promise.all([store.list("customers"), store.list("reservations")]);
      const rows = customers.map((c) => {
        const mine = reservations.filter((r) => String(r.customer_id) === String(c.id));
        const last = mine.map((r) => String(r.created_at || "")).sort().pop() || null;
        return merge(c, { total_reservations: mine.length, total_spent: sum(mine, (r) => r.total_amount), last_reservation: last });
      });
      rows.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
      res.json(rows);
    } catch (e) { next(e); }
  });

  app.get("/api/customers/:id", async (req, res, next) => {
    try {
      const customer = await store.get("customers", req.params.id);
      if (!customer) return res.status(404).json({ error: "Cliente no encontrado" });
      const [mine, domes] = await Promise.all([store.list("reservations", { where: { customer_id: Number(customer.id) } }), store.list("domes")]);
      const dMap = new Map(domes.map((d) => [String(d.id), d.name]));
      const reservations = mine
        .map((r) => merge(r, { dome_name: dMap.get(String(r.dome_id)) }))
        .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
      res.json({ customer, reservations });
    } catch (e) { next(e); }
  });

  // =============================================================================================
  // 7. Finances & dashboard
  // =============================================================================================
  // Quién soy (para que el panel sepa si es administrador o recepción): la verificación la hace el servidor.
  app.get("/api/auth/me", (req, res) => {
    res.json({ email: (req as any).adminEmail, role: (req as any).adminRole, name: (req as any).adminName || "" });
  });

  app.get("/api/analytics/charts", async (_req, res, next) => {
    try {
      const domes = await store.list("domes");
      const reservations = (await store.list("reservations")).filter((r) => r.status !== "Cancelada");
      const monthNames = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
      const current = now();
      const DAY = 86400000;
      const nightsOf = (r: Row) => Math.max(1, Math.round((Date.parse(String(r.check_out)) - Date.parse(String(r.check_in))) / DAY) || 1);
      const confirmedStates = ["Confirmada", "Check-in", "Hospedado", "Check-out", "Completada"];

      // 1. Últimos 6 meses, por mes de llegada (check_in): solo datos reales.
      const months: { key: string; label: string }[] = [];
      for (let i = 5; i >= 0; i--) {
        const d = new Date(current.getFullYear(), current.getMonth() - i, 1);
        months.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, label: `${monthNames[d.getMonth()]} '${String(d.getFullYear()).slice(-2)}` });
      }
      const monthlyRevenue: any[] = [];
      const bookingTrends: any[] = [];
      for (const m of months) {
        const mine = reservations.filter((r) => String(r.check_in).slice(0, 7) === m.key);
        const revenue = sum(mine, (r) => r.total_amount);
        monthlyRevenue.push({ month: m.label, revenue, collected: sum(mine, (r) => r.amount_paid), projected: revenue });
        bookingTrends.push({
          month: m.label,
          totalBookings: mine.length,
          confirmed: mine.filter((r) => confirmedStates.includes(String(r.status))).length,
          guests: sum(mine, (r) => r.guests),
          avgNights: mine.length ? Math.round((sum(mine, nightsOf) / mine.length) * 10) / 10 : 0,
        });
      }

      // 2. Ocupación por domo en los últimos 30 días
      const windowEnd = new Date(Date.UTC(current.getFullYear(), current.getMonth(), current.getDate()));
      const windowStart = new Date(windowEnd.getTime() - 30 * DAY);
      const domeColors = ["#10b981", "#06b6d4", "#8b5cf6", "#f59e0b", "#ec4899", "#3b82f6"];
      const domeOccupancy = domes.map((dome, idx) => {
        const matching = reservations.filter((r) => Number(r.dome_id) === Number(dome.id));
        let nights = 0;
        for (const r of matching) {
          const from = Math.max(Date.parse(String(r.check_in)), windowStart.getTime());
          const to = Math.min(Date.parse(String(r.check_out)), windowEnd.getTime());
          if (to > from) nights += Math.round((to - from) / DAY);
        }
        return {
          id: dome.id,
          name: dome.name,
          shortName: String(dome.name).replace("Domo ", ""),
          code: dome.code,
          occupancyRate: Math.min(100, Math.round((nights / 30) * 1000) / 10),
          nightsBooked: nights,
          capacity: dome.capacity,
          pricePerNight: dome.price_per_night,
          revenue: sum(matching, (r) => r.total_amount),
          color: domeColors[idx % domeColors.length],
        };
      });

      const thisMonth = monthlyRevenue[monthlyRevenue.length - 1];
      const lastMonth = monthlyRevenue[monthlyRevenue.length - 2];
      const top = [...domeOccupancy].sort((x, y) => y.revenue - x.revenue)[0];
      res.json({
        bookingTrends,
        domeOccupancy,
        monthlyRevenue,
        summary: {
          avgOccupancy: domeOccupancy.length ? Math.round((sum(domeOccupancy, (d) => d.occupancyRate) / domeOccupancy.length) * 10) / 10 : 0,
          topDome: top && top.revenue > 0 ? `${top.name} (${top.code})` : "Sin reservas aún",
          avgTicketCOP: reservations.length ? Math.round(sum(reservations, (r) => r.total_amount) / reservations.length) : 0,
          totalBookingsThisMonth: bookingTrends[bookingTrends.length - 1].totalBookings,
          growthPercentage: lastMonth && lastMonth.revenue > 0 ? Math.round(((thisMonth.revenue - lastMonth.revenue) / lastMonth.revenue) * 1000) / 10 : 0,
        },
      });
    } catch (e) { next(e); }
  });

  app.get("/api/finances/summary", async (_req, res, next) => {
    try {
      const current = now();
      const todayStr = current.toISOString().split("T")[0];
      const firstDayMonth = todayStr.substring(0, 8) + "01";
      const firstDayYear = todayStr.substring(0, 5) + "01-01";
      const weekAgo = sqlTime(new Date(current.getTime() - 7 * 86400000));

      const [payments, reservations] = await Promise.all([store.list("payments"), store.list("reservations")]);
      const created = (p: Row) => String(p.created_at || "");
      const inWeek = payments.filter((p) => created(p) >= weekAgo);

      // Dashboard daily income chart data (last 7 days)
      const byDay = new Map<string, number>();
      for (const p of inWeek) byDay.set(created(p).slice(0, 10), (byDay.get(created(p).slice(0, 10)) || 0) + (Number(p.amount) || 0));
      const dailyChart = [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, total]) => ({ date, total }));

      const live = reservations.filter((r) => r.status !== "Cancelada");
      res.json({
        todayRevenue: sum(payments.filter((p) => created(p).slice(0, 10) === todayStr), (p) => p.amount),
        weekRevenue: sum(inWeek, (p) => p.amount),
        monthRevenue: sum(payments.filter((p) => created(p) >= firstDayMonth + " 00:00:00"), (p) => p.amount),
        yearRevenue: sum(payments.filter((p) => created(p) >= firstDayYear + " 00:00:00"), (p) => p.amount),
        totalBooked: sum(live, (r) => r.total_amount),
        totalCollected: sum(payments, (p) => p.amount),
        totalPending: sum(live, (r) => r.amount_pending),
        dailyChart,
      });
    } catch (e) { next(e); }
  });

  app.get("/api/dashboard/metrics", async (_req, res, next) => {
    try {
      const todayStr = now().toISOString().split("T")[0];
      const [reservations, domes] = await Promise.all([store.list("reservations"), store.list("domes")]);
      const live = reservations.filter((r) => r.status !== "Cancelada");
      const totalDomes = domes.filter((d) => d.status !== "Fuera de servicio").length;
      const occupied = new Set(
        reservations
          .filter((r) => r.check_in <= todayStr && r.check_out > todayStr && ["Confirmada", "Check-in", "Hospedado"].includes(r.status))
          .map((r) => String(r.dome_id)),
      ).size;
      res.json({
        reservationsToday: reservations.filter((r) => String(r.created_at || "").slice(0, 10) === todayStr).length,
        checkInsToday: live.filter((r) => r.check_in === todayStr).length,
        checkOutsToday: live.filter((r) => r.check_out === todayStr).length,
        occupiedDomes: occupied,
        availableDomes: Math.max(0, totalDomes - occupied),
        pendingReservations: reservations.filter((r) => r.status === "Pendiente").length,
        activeDomesList: domes,
      });
    } catch (e) { next(e); }
  });

  // =============================================================================================
  // 9. Users, audit and settings
  // =============================================================================================
  app.get("/api/users", async (_req, res, next) => {
    try {
      res.json((await store.list("users")).map(({ id, username, full_name, email, role, status, created_at }) => ({ id, username, full_name, email, role, status, created_at })));
    } catch (e) { next(e); }
  });

  app.post("/api/users", async (req, res) => {
    try {
      const { username, password, full_name, email, role, status, user_name } = req.body;
      if (!username || !password || String(password).length < 8) {
        return res.status(400).json({ error: "El usuario y una contraseña de al menos 8 caracteres son obligatorios." });
      }
      const row = await store.transaction(async (tx) => {
        if ((await tx.list("users", { where: { username: String(username) } })).length > 0) return null;
        return tx.insert("users", {
          username, password_hash: hashPassword(String(password)), full_name, email, role: role || "ADMIN", status: status || "Activo", created_at: sqlTime(now()),
        });
      });
      if (!row) return res.status(400).json({ error: "Ese usuario ya existe." });
      await audit(user_name || "SuperAdmin", "CREAR_USUARIO", "Usuario", String(row.id), `Creación de administrador ${username} (${role})`);
      res.json({ success: true, id: row.id });
    } catch (err: any) { res.status(400).json({ error: err.message }); }
  });

  // Equipo: quién puede entrar al panel. Solo el administrador (recepción no puede leer ni cambiar esto).
  // Las cuentas de recepción se guardan en la base de datos: se agregan o quitan sin tocar Vercel.
  app.get("/api/staff", async (_req, res, next) => {
    try {
      const saved = (await store.list("staff")).map((m) => ({
        email: String(m.email), name: String(m.name || ""), role: "RECEPCION", fixed: false, created_at: m.created_at, created_by: m.created_by,
      }));
      const fixed = [
        ...ADMIN_EMAILS.map((email) => ({ email, name: "", role: "SUPERADMIN", fixed: true })),
        ...SUBADMIN_EMAILS.filter((e) => !saved.some((m) => m.email === e)).map((email) => ({ email, name: "", role: "RECEPCION", fixed: true })),
      ];
      res.json([...fixed, ...saved.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))]);
    } catch (e) { next(e); }
  });

  app.post("/api/staff", async (req, res) => {
    try {
      const email = normalizeEmail(String(req.body?.email || ""));
      const name = String(req.body?.name || "").trim().slice(0, 80);
      if (!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(email)) return res.status(400).json({ error: "Escribe un correo válido." });
      if (ADMIN_EMAILS.includes(email)) return res.status(400).json({ error: "Ese correo ya es de administrador." });
      await store.set("staff", email, { id: email, email, name, role: "RECEPCION", status: "Activo", created_at: sqlTime(now()), created_by: (req as any).adminEmail });
      await audit((req as any).adminEmail, "AGREGAR_RECEPCION", "Equipo", email, `Se dio acceso de recepción a ${email}`);
      res.json({ success: true });
    } catch (err: any) { res.status(400).json({ error: err.message }); }
  });

  app.delete("/api/staff/:email", async (req, res) => {
    try {
      const email = normalizeEmail(decodeURIComponent(req.params.email));
      await store.remove("staff", email);
      await audit((req as any).adminEmail, "QUITAR_RECEPCION", "Equipo", email, `Se quitó el acceso de recepción a ${email}`);
      res.json({ success: true });
    } catch (err: any) { res.status(400).json({ error: err.message }); }
  });

  // ---------- Inventario del bar (solo administrador) ----------
  const barFields = (body: any) => {
    const name = String(body?.name || "").trim().slice(0, 80);
    if (!name) throw new Error("Escribe el nombre del producto.");
    const whole = (v: any, label: string) => {
      const n = Number(v ?? 0);
      if (!Number.isInteger(n) || n < 0 || n > 100_000_000) throw new Error(`${label}: escribe un número entero, sin signos ni puntos.`);
      return n;
    };
    return { name, quantity: whole(body?.quantity, "Cantidad"), min_quantity: whole(body?.min_quantity, "Avisar cuando queden"), price: whole(body?.price, "Precio de venta") };
  };

  app.get("/api/bar-inventory", async (_req, res, next) => {
    try {
      const rows = await store.list("bar_inventory");
      res.json(rows.sort((a, b) => String(a.name).localeCompare(String(b.name), "es")));
    } catch (e) { next(e); }
  });

  app.post("/api/bar-inventory", async (req, res) => {
    try {
      const data = barFields(req.body);
      const row = await store.insert("bar_inventory", { ...data, updated_at: sqlTime(now()) });
      await audit((req as any).adminEmail, "CREAR_PRODUCTO_BAR", "Bar", String(row.id), `${data.name}: ${data.quantity} unidades`);
      res.json(row);
    } catch (err: any) { res.status(400).json({ error: err.message }); }
  });

  app.put("/api/bar-inventory/:id", async (req, res) => {
    try {
      const data = barFields(req.body);
      const ok = await store.update("bar_inventory", req.params.id, { ...data, updated_at: sqlTime(now()) });
      if (!ok) return res.status(404).json({ error: "Ese producto ya no existe." });
      await audit((req as any).adminEmail, "ACTUALIZAR_PRODUCTO_BAR", "Bar", req.params.id, `${data.name}: ${data.quantity} unidades`);
      res.json({ success: true });
    } catch (err: any) { res.status(400).json({ error: err.message }); }
  });

  // Entrada o salida de unidades: se suma sobre lo que hay en ese momento y nunca baja de cero.
  app.post("/api/bar-inventory/:id/move", async (req, res) => {
    try {
      const delta = Number(req.body?.delta);
      if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 10_000) return res.status(400).json({ error: "Cantidad no válida." });
      const id = req.params.id;
      const done = await store.transaction(async (tx) => {
        const row = await tx.get("bar_inventory", id);
        if (!row) return null;
        const quantity = Math.max(0, (Number(row.quantity) || 0) + delta);
        tx.update("bar_inventory", id, { quantity, updated_at: sqlTime(now()) });
        return { name: String(row.name), quantity };
      });
      if (!done) return res.status(404).json({ error: "Ese producto ya no existe." });
      await audit((req as any).adminEmail, delta > 0 ? "ENTRADA_BAR" : "SALIDA_BAR", "Bar", id, `${done.name}: ${delta > 0 ? "+" : ""}${delta}, quedan ${done.quantity}`);
      res.json({ success: true, quantity: done.quantity });
    } catch (err: any) { res.status(400).json({ error: err.message }); }
  });

  app.delete("/api/bar-inventory/:id", async (req, res) => {
    try {
      const row = await store.get("bar_inventory", req.params.id);
      if (!row) return res.status(404).json({ error: "Ese producto ya no existe." });
      await store.remove("bar_inventory", req.params.id);
      await audit((req as any).adminEmail, "QUITAR_PRODUCTO_BAR", "Bar", req.params.id, `${row.name} (tenía ${row.quantity})`);
      res.json({ success: true });
    } catch (err: any) { res.status(400).json({ error: err.message }); }
  });

  app.get("/api/audit", async (_req, res, next) => {
    try { res.json(await store.list("audit_logs", { orderBy: { field: "timestamp", dir: "desc" }, limit: 100 })); } catch (e) { next(e); }
  });

  app.get("/api/settings", async (_req, res, next) => {
    try {
      const settings: Record<string, string> = {};
      for (const r of await store.list("settings")) settings[String(r.key)] = r.value;
      res.json(settings);
    } catch (e) { next(e); }
  });

  app.put("/api/settings", async (req, res) => {
    try {
      for (const [key, value] of Object.entries(req.body || {})) await store.set("settings", key, { id: key, key, value: String(value) });
      await audit("Admin", "ACTUALIZAR_CONFIGURACION", "Configuracion", "settings", "Actualización de parámetros generales del glamping");
      res.json({ success: true });
    } catch (err: any) { res.status(400).json({ error: err.message }); }
  });

  // =============================================================================================
  // 12. AI Concierge / Assistant (Gemini API)
  // =============================================================================================
  app.post("/api/ai/chat", async (req, res) => {
    try {
      const message = String(req.body?.message ?? "").trim().slice(0, 1000);
      if (!message) return res.status(400).json({ reply: "Escribe tu pregunta y con gusto te ayudo." });
      const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY || "" });

      const systemInstruction = `Eres el Asistente Virtual Inteligente de "Eco Glamping Chinauta", un exclusivo centro de glamping ubicado en Chinauta / Fusagasugá, Cundinamarca, Colombia.
    Cuentas con 6 domos ecológicos de lujo: Huitaca, Bochica, Bachué, Luna Chía, Chiminichagua y Xue Sol.
    Ofreces experiencias de desconexión, naturaleza, jacuzzis privados, mallas de descanso, gastronomía local y avistamiento de estrellas.
    PASADÍA: de 7:00 a.m. a 2:00 p.m., solo de lunes a jueves (no aplica en festivos; un lunes festivo cuenta como fin de semana), $250.000 COP. DESCUENTOS: 10% automático de lunes a jueves (no en festivos); un código promocional suma 5, 10 o 15% adicional. Estadía: llegada 3:00 p.m., salida 11:00 a.m.
    LLEGADA: se camina 10 a 15 minutos por un sendero ecológico en buen estado hasta el domo; los domos están separados 100 a 150 metros entre sí para dar privacidad. Menciónalo siempre que pregunten por la llegada o el acceso.
    FOGATA: ningún domo tiene fogata propia. Hay una sola fogata comunitaria, compartida por todos los huéspedes del glamping.
    FRIGOBAR: cada domo tiene un frigobar (nevera pequeña) con gaseosas, bebidas alcohólicas y snacks; todo es consumo aparte. BAR: el glamping vende cerveza, aguardiente, ron, vino y champaña (consumo aparte; precios por WhatsApp). Los huéspedes no necesitan traer bebidas.

    MENÚ CHINAUTA ECO GLAMPING (CENAS Y ALMUERZOS):
    #1 Trucha gratinada, en salsa de champiñones o asada a la parrilla. Incluye papas fritas, ensalada y jugo natural ($60.000 COP).
    #2 Carne de res, cerdo o pechuga, gratinada con queso, en salsa de champiñones o asada a la parrilla. Incluye papas fritas, ensalada y jugo natural ($50.000 COP).
    #5 Combo de hamburguesa artesanal. Incluye papas fritas y gaseosa ($40.000 COP).
    Lo que se indica como incluido ya va en el precio del plato: no se cobra aparte y no hay complementos para elegir.

    TARIFAS POR NOCHE (COP): Huitaca $350.000, Bochica $400.000, Bachué $400.000, Luna Chía $420.000, Chiminichagua $450.000, Xue Sol $450.000.

    Responde de forma amable, profesional, elegante y acogedora a los clientes, ayudándoles con información sobre tarifas, ubicación, clima, reservas, el menú gastronómico y servicios adicionales.`;

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: message,
        config: { systemInstruction, temperature: 0.7 },
      });
      res.json({ reply: response.text || "" });
    } catch (err: any) {
      console.error("AI Chat error:", err);
      res.status(500).json({ reply: "Hola, soy el asistente virtual de Eco Glamping Chinauta. En este momento estoy experimentando alta concurrencia. Puedes escribirnos por WhatsApp al +57 324 296 9426 para atenderte de inmediato." });
    }
  });

  // Every /api answer is JSON: unknown routes, malformed request bodies and unexpected errors never return an HTML page
  // (the website would otherwise fail with "Unexpected token '<'" when confirming a booking).
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Ruta no encontrada." });
  });

  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) return next(err);
    if (!req.path.startsWith("/api")) return next(err);
    const status = err?.type === "entity.parse.failed" ? 400 : Number(err?.status || err?.statusCode) || 500;
    if (status >= 500) console.error("[api] error no controlado:", err);
    res.status(status >= 400 && status < 600 ? status : 500).json({
      error: status === 400
        ? "La solicitud no es válida: el cuerpo no es un JSON correcto."
        : status === 413
          ? "La solicitud es demasiado grande."
          : "Ocurrió un error inesperado. Inténtalo de nuevo.",
    });
  });

  return app;
}
