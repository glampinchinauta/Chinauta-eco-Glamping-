import React, { lazy, Suspense, useEffect, useState } from 'react';
import { loadAnalyticsIfConsented } from './lib/analytics';
import { signOut } from 'firebase/auth';
import { auth } from './lib/firebase';
import { Navbar } from './components/Navbar';
import { HomePortal } from './components/HomePortal';
import { LegalSection, readLegalParam } from './components/LegalView';
import { CookieBanner } from './components/CookieBanner';
import { EditModeBar } from './components/EditModeBar';
import { setSiteEditMode } from './lib/useIsAdmin';
import { MotionConfig, motion } from 'framer-motion';
import { AdminUser } from './types';
import { toAdminUser } from './lib/adminUser';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { useDynamicSEO } from './utils/seoConfig';
import { DOME_PAGES, pathForTab, tabForPath } from './config/seoPages';

// Las partes pesadas se descargan solo cuando se necesitan: la portada abre mucho más rápido en el celular.
const lazyNamed = <K extends string>(load: () => Promise<Record<K, React.ComponentType<any>>>, key: K) =>
  lazy(() => load().then((m) => ({ default: m[key] })));
const AvailabilityChecker = lazyNamed(() => import('./components/AvailabilityChecker'), 'AvailabilityChecker');
const ContactView = lazyNamed(() => import('./components/ContactView'), 'ContactView');
const InteractiveMap = lazyNamed(() => import('./components/InteractiveMap'), 'InteractiveMap');
const FoodMenuSection = lazyNamed(() => import('./components/FoodMenuSection'), 'FoodMenuSection');
const BarSection = lazyNamed(() => import('./components/BarSection'), 'BarSection');
const MassagesSection = lazyNamed(() => import('./components/MassagesSection'), 'MassagesSection');
const FAQSection = lazyNamed(() => import('./components/FAQSection'), 'FAQSection');
const DecorationsSection = lazyNamed(() => import('./components/DecorationsSection'), 'DecorationsSection');
const LegalView = lazyNamed(() => import('./components/LegalView'), 'LegalView');
const BookingWizardModal = lazyNamed(() => import('./components/BookingWizardModal'), 'BookingWizardModal');
const MyReservationsModal = lazyNamed(() => import('./components/MyReservationsModal'), 'MyReservationsModal');
const OnTheWayModal = lazyNamed(() => import('./components/OnTheWayModal'), 'OnTheWayModal');
const AdminLoginModal = lazyNamed(() => import('./components/AdminLoginModal'), 'AdminLoginModal');
const DomePage = lazyNamed(() => import('./components/DomePage'), 'DomePage');
const AdminDashboard = lazyNamed(() => import('./components/AdminDashboard'), 'AdminDashboard');
const AiConciergeChat = lazyNamed(() => import('./components/AiConciergeChat'), 'AiConciergeChat');

/** Verdadero desde la primera vez que `value` fue verdadero (para montar un módulo pesado solo tras abrirlo). */
function useEverTrue(value: boolean) {
  const [ever, setEver] = useState(value);
  useEffect(() => { if (value) setEver(true); }, [value]);
  return ever || value;
}

const PageLoading = () => (
  <div className="flex items-center justify-center py-24 text-slate-400 text-sm" role="status" aria-live="polite">Cargando…</div>
);

const ADMIN_PANEL_KEY = 'egc_admin_panel';

function AppContent() {
  const { t, language } = useLanguage();
  // Links such as /?legal=terminos open the legal page directly (used by the booking form).
  const [activeTab, setActiveTab] = useState(() => (readLegalParam() ? 'legal' : tabForPath(window.location.pathname) || 'home'));

  // Cada sección tiene su propia dirección (/menu, /masajes…): así Google las encuentra y se pueden compartir.
  useEffect(() => {
    const path = pathForTab(activeTab);
    if (window.location.pathname.replace(/\/+$/, '') !== path.replace(/\/+$/, '')) window.history.replaceState(window.history.state, '', path);
  }, [activeTab]);
  const [legalSection, setLegalSection] = useState<LegalSection>(() => readLegalParam() || 'privacidad');

  // Returning visitors who already accepted analytics: load it on arrival (does nothing otherwise).
  useEffect(() => { loadAnalyticsIfConsented(); }, []);
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);

  // Al recargar la pestaña, el panel vuelve a abrirse solo si estaba abierto en ella.
  // El servidor vuelve a comprobar que la cuenta sea de administración.
  useEffect(() => {
    if (!sessionStorage.getItem(ADMIN_PANEL_KEY)) return;
    let cancelled = false;
    (async () => {
      await auth.authStateReady();
      const user = auth.currentUser;
      if (!user) return;
      const res = await fetch('/api/auth/me', { headers: { Authorization: `Bearer ${await user.getIdToken()}` } });
      if (!res.ok || cancelled) return;
      setAdminUser(toAdminUser(await res.json(), user));
    })().catch(() => {});
    return () => { cancelled = true; };
  }, []);

  // Centralized Dynamic SEO Configuration Utility
  useDynamicSEO(adminUser ? 'admin' : activeTab);

  // Modals
  const [isBookingOpen, setIsBookingOpen] = useState(false);
  const [bookingDomeId, setBookingDomeId] = useState<number | undefined>(undefined);
  const [bookingCheckIn, setBookingCheckIn] = useState<string | undefined>(undefined);
  const [bookingCheckOut, setBookingCheckOut] = useState<string | undefined>(undefined);

  const [isMyReservationsOpen, setIsMyReservationsOpen] = useState(false);
  // "Voy en camino": se abre con el enlace /?en-camino=CODIGO (lo envía el equipo por WhatsApp) o desde Mis reservas.
  const [onTheWay, setOnTheWay] = useState<{ open: boolean; code: string; contact: string }>(() => {
    const code = new URLSearchParams(window.location.search).get('en-camino') || '';
    return { open: !!code, code: code.toUpperCase(), contact: '' };
  });
  const [isAdminLoginOpen, setIsAdminLoginOpen] = useState(false);

  const goTo = (tab: string) => (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return; // abrir en otra pestaña funciona normal
    e.preventDefault();
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openLegal = (section: LegalSection) => {
    setLegalSection(section);
    setActiveTab('legal');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenBooking = (domeId?: number) => {
    setBookingDomeId(domeId);
    setBookingCheckIn(undefined);
    setBookingCheckOut(undefined);
    setIsBookingOpen(true);
  };

  const handleOpenBookingWithDates = (checkIn: string, checkOut: string, domeId: number) => {
    setBookingCheckIn(checkIn);
    setBookingCheckOut(checkOut);
    setBookingDomeId(domeId);
    setIsBookingOpen(true);
  };

  const bookingMounted = useEverTrue(isBookingOpen);
  const reservationsMounted = useEverTrue(isMyReservationsOpen);
  const onTheWayMounted = useEverTrue(onTheWay.open);
  const loginMounted = useEverTrue(isAdminLoginOpen);
  const [chatReady, setChatReady] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setChatReady(true), 3000);
    return () => window.clearTimeout(id);
  }, []);

  // If admin is logged in, show admin dashboard
  if (adminUser) {
    return (
      <Suspense fallback={<PageLoading />}>
      <AdminDashboard
        user={adminUser}
        onLogout={() => { sessionStorage.removeItem(ADMIN_PANEL_KEY); setAdminUser(null); signOut(auth).catch(() => {}); }}
        onEditSite={() => { sessionStorage.removeItem(ADMIN_PANEL_KEY); setSiteEditMode(true); setAdminUser(null); window.scrollTo(0, 0); }}
      />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 font-sans antialiased">
      <EditModeBar />

      {/* Navbar with Language Switcher */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenBooking={() => handleOpenBooking()}
        onOpenAdminLogin={() => setIsAdminLoginOpen(true)}
        onOpenMyReservations={() => setIsMyReservationsOpen(true)}
      />

      {/* Main Content Area */}
      <div className="flex-1 pb-20 lg:pb-0 overflow-x-hidden">
        <Suspense fallback={<PageLoading />}>
        <motion.div key={activeTab} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>
        {activeTab === 'home' && (
          <HomePortal
            onOpenBooking={handleOpenBooking}
            onNavigateTab={setActiveTab}
          />
        )}

        {activeTab.startsWith('domo-') && (
          <DomePage domeId={Number(activeTab.slice(5))} onOpenBooking={handleOpenBooking} onNavigateTab={goTo} />
        )}

        {activeTab === 'availability' && (
          <AvailabilityChecker
            onOpenBookingWithDates={handleOpenBookingWithDates}
          />
        )}

        {activeTab === 'domes' && (
          <HomePortal
            onOpenBooking={handleOpenBooking}
            onNavigateTab={setActiveTab}
          />
        )}

        {activeTab === 'faq' && (
          <FAQSection />
        )}

        {activeTab === 'contact' && (
          <ContactView />
        )}

        {activeTab === 'map' && (
          <InteractiveMap />
        )}

        {activeTab === 'menu' && (
          <>
            <FoodMenuSection onOpenBooking={handleOpenBooking} />
            <BarSection />
          </>
        )}

        {activeTab === 'masajes' && (
          <MassagesSection onOpenBooking={handleOpenBooking} />
        )}

        {activeTab === 'decoraciones' && (
          <DecorationsSection onOpenBooking={handleOpenBooking} />
        )}

        {activeTab === 'legal' && (
          <LegalView key={legalSection} initialSection={legalSection} />
        )}
        </motion.div>
        </Suspense>
      </div>

      {/* Footer */}
      {/* On phones and tablets the bottom bar covers the last ~80px: leave room so nothing hides behind it. */}
      <footer className="bg-slate-950 text-slate-400 pt-12 pb-28 lg:pb-12 border-t border-slate-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8 mb-8">
          <div className="space-y-4">
            <div className="flex items-center space-x-3">
              <div className="w-9 h-9 rounded-lg bg-white flex items-center justify-center overflow-hidden border border-slate-800">
                <img src="/logo.jpg" alt="Eco Glamping Chinauta" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
              </div>
              <span className="font-bold text-white text-base">Eco Glamping Chinauta</span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              {t('footer.brand_desc')}
            </p>
          </div>

          <div>
            <h4 className="font-bold text-white text-sm mb-3">{t('footer.domes_title')}</h4>
            <ul className="space-y-2 text-xs">
              {DOME_PAGES.map((p) => (
                <li key={p.path}><a href={p.path} onClick={goTo(p.tab)} className="hover:text-emerald-400">{language === 'en' ? 'Dome' : 'Domo'} {p.domeId} — {p.name.replace('Domo ', '')}</a></li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="font-bold text-white text-sm mb-3">{t('footer.links_title')}</h4>
            <ul className="space-y-2 text-xs">
              <li><a href="/" onClick={goTo('home')} className="hover:text-emerald-400">{t('nav.home')}</a></li>
              <li><a href="/disponibilidad" onClick={goTo('availability')} className="hover:text-emerald-400">{t('nav.availability')}</a></li>
              <li><a href="/menu" onClick={goTo('menu')} className="hover:text-emerald-400">{t('nav.menu')}</a></li>
              <li><a href="/decoraciones" onClick={goTo('decoraciones')} className="hover:text-emerald-400">{language === 'en' ? 'Romantic decorations' : 'Decoración romántica'}</a></li>
              <li><a href="/masajes" onClick={goTo('masajes')} className="hover:text-emerald-400">{language === 'en' ? 'Massages' : 'Masajes'}</a></li>
              <li><a href="/como-llegar" onClick={goTo('map')} className="hover:text-emerald-400">{language === 'en' ? 'How to get here' : 'Cómo llegar'}</a></li>
              <li><a href="/preguntas-frecuentes" onClick={goTo('faq')} className="hover:text-emerald-400">{t('nav.faq')}</a></li>
              <li><a href="/contacto" onClick={goTo('contact')} className="hover:text-emerald-400">{t('nav.contact')}</a></li>
              <li><button onClick={() => setIsMyReservationsOpen(true)} className="hover:text-emerald-400">{t('nav.my_reservations')}</button></li>
              <li><button onClick={() => setIsAdminLoginOpen(true)} className="hover:text-emerald-400">{t('nav.admin')}</button></li>
            </ul>
          </div>

          <div>
            <h4 className="font-bold text-white text-sm mb-3">Legal</h4>
            <ul className="space-y-2 text-xs">
              <li><button onClick={() => openLegal('privacidad')} className="hover:text-emerald-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded">Política de privacidad</button></li>
              <li><button onClick={() => openLegal('terminos')} className="hover:text-emerald-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded">Términos y condiciones</button></li>
              <li><button onClick={() => openLegal('reembolsos')} className="hover:text-emerald-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded">Reembolsos y cancelaciones</button></li>
              <li><button onClick={() => openLegal('cookies')} className="hover:text-emerald-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded">Cookies</button></li>
              <li><button onClick={() => openLegal('derechos')} className="hover:text-emerald-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded">Derechos de autor</button></li>
              <li><button onClick={() => openLegal('mis-datos')} className="hover:text-emerald-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded">Descargar o borrar mis datos</button></li>
            </ul>
          </div>

          <div>
            <h4 className="font-bold text-white text-sm mb-3">{t('footer.contact_title')}</h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              Vía Principal Chinauta Km 4.5<br />
              Fusagasugá, Cundinamarca, Colombia<br />
              WhatsApp: +57 324 296 9426<br />
              ecoglampingventas@gmail.com
            </p>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-8 pt-8 border-t border-slate-900 text-center text-xs text-slate-500">
          {t('footer.copyright')}
        </div>
      </footer>

      {/* Floating AI Concierge Chatbot */}
      {chatReady && <Suspense fallback={null}><AiConciergeChat /></Suspense>}

      {/* Cookie notice */}
      <CookieBanner onOpenCookiePolicy={() => openLegal('cookies')} />

      {/* Booking Wizard Modal */}
      <Suspense fallback={null}>
      {bookingMounted && <BookingWizardModal
        isOpen={isBookingOpen}
        onClose={() => setIsBookingOpen(false)}
        initialDomeId={bookingDomeId}
        initialCheckIn={bookingCheckIn}
        initialCheckOut={bookingCheckOut}
        onSuccess={(code: string) => {
          // Success callback
        }}
      />}

      {/* My Reservations Modal */}
      {reservationsMounted && <MyReservationsModal
        isOpen={isMyReservationsOpen}
        onClose={() => setIsMyReservationsOpen(false)}
        onOnTheWay={(code: string, contact: string) => { setIsMyReservationsOpen(false); setOnTheWay({ open: true, code, contact }); }}
      />}

      {/* Voy en camino */}
      {onTheWayMounted && <OnTheWayModal
        isOpen={onTheWay.open}
        initialCode={onTheWay.code}
        initialContact={onTheWay.contact}
        onClose={() => setOnTheWay(prev => ({ ...prev, open: false }))}
      />}

      {/* Admin Login Modal */}
      {loginMounted && <AdminLoginModal
        isOpen={isAdminLoginOpen}
        onClose={() => setIsAdminLoginOpen(false)}
        onLoginSuccess={(user: AdminUser) => { sessionStorage.setItem(ADMIN_PANEL_KEY, '1'); setAdminUser(user); }}
      />}
      </Suspense>

    </div>
  );
}

export function App() {
  return (
    <LanguageProvider>
      <MotionConfig reducedMotion="user">
        <AppContent />
      </MotionConfig>
    </LanguageProvider>
  );
}

export default App;
