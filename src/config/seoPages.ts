/**
 * Páginas públicas con dirección propia, para que Google pueda mostrar cada una por separado.
 * Lo usan el sitio (src/App.tsx, seoConfig.ts) y la compilación (vite.config.ts: HTML de cada página y sitemap.xml).
 */
export interface SeoPage { tab: string; path: string; title: string; description: string; heading: string; text: string }

const SECTION_PAGES: SeoPage[] = [
  {
    tab: 'availability', path: '/disponibilidad',
    title: 'Precios y disponibilidad | Glamping en Chinauta con jacuzzi',
    description: 'Consulte fechas libres y precios por noche de los 6 domos con jacuzzi privado de Eco Glamping Chinauta, en Fusagasugá. Reserva directa, desayuno incluido.',
    heading: 'Precios y disponibilidad de los domos en Chinauta',
    text: 'Elija sus fechas y vea qué domos están libres. Todos tienen jacuzzi privado, cama King, baño privado y desayuno campesino incluido.',
  },
  {
    tab: 'decoraciones', path: '/decoraciones',
    title: 'Decoración romántica en domo: aniversarios y cumpleaños | Chinauta',
    description: 'Sorprenda a su pareja con un domo decorado en Chinauta, Fusagasugá: globos, mensaje personalizado y detalles para aniversarios, cumpleaños y propuestas.',
    heading: 'Decoración romántica para aniversarios y cumpleaños en Chinauta',
    text: 'Decoramos su domo con globos, mensaje personalizado y detalles para una noche especial en pareja.',
  },
  {
    tab: 'masajes', path: '/masajes',
    title: 'Masajes en su domo | Eco Glamping Chinauta, Fusagasugá',
    description: 'Agregue un masaje a su estadía en Eco Glamping Chinauta y relájese sin salir de su domo, rodeado de naturaleza en Fusagasugá, Cundinamarca.',
    heading: 'Masajes en su domo en Chinauta',
    text: 'Agregue un masaje a su estadía y descanse sin salir de su domo.',
  },
  {
    tab: 'menu', path: '/menu',
    title: 'Menú: comida y bebidas en el glamping | Eco Glamping Chinauta',
    description: 'Vea el menú de Eco Glamping Chinauta: trucha, carnes a la parrilla, hamburguesa, picadas y bebidas para acompañar su noche en el domo.',
    heading: 'Menú de comidas y bebidas de Eco Glamping Chinauta',
    text: 'Trucha, carnes, hamburguesa, picadas y bebidas preparadas en el glamping. Se cobran aparte de la reserva.',
  },
  {
    tab: 'map', path: '/como-llegar',
    title: 'Cómo llegar a Eco Glamping Chinauta desde Bogotá | Fusagasugá',
    description: 'Ubicación y ruta desde Bogotá hasta Eco Glamping Chinauta, en Fusagasugá, Cundinamarca, y qué lugares conocer cerca de Chinauta.',
    heading: 'Cómo llegar a Eco Glamping Chinauta',
    text: 'Estamos en Chinauta, Fusagasugá, Cundinamarca. Vea la ruta desde Bogotá y los lugares cercanos.',
  },
  {
    tab: 'faq', path: '/preguntas-frecuentes',
    title: 'Preguntas frecuentes: mascotas, jacuzzi y pagos | Eco Glamping Chinauta',
    description: 'Resuelva sus dudas antes de reservar en Eco Glamping Chinauta: horarios, mascotas, jacuzzi privado, qué incluye el precio y formas de pago.',
    heading: 'Preguntas frecuentes de Eco Glamping Chinauta',
    text: 'Horarios, mascotas, jacuzzi privado, qué incluye el precio y formas de pago.',
  },
  {
    tab: 'contact', path: '/contacto',
    title: 'Contacto y reservas por WhatsApp | Eco Glamping Chinauta',
    description: 'Escríbanos por WhatsApp al +57 324 296 9426 para reservar su domo con jacuzzi privado en Chinauta, Fusagasugá, o para organizar una fecha especial.',
    heading: 'Contacto y reservas de Eco Glamping Chinauta',
    text: 'Escríbanos por WhatsApp al +57 324 296 9426 o al correo ecoglampingventas@gmail.com.',
  },
];

interface DomePageInfo extends SeoPage { domeId: number; name: string; price: number }

// [id, nombre, dirección, precio por noche, lo que lo distingue]
const DOMES: [number, string, string, number, string][] = [
  [1, 'Huitaca', 'huitaca', 350000, 'malla de descanso tipo catamarán y vista a las montañas'],
  [2, 'Bochica', 'bochica', 400000, 'cama King, cama pequeña y malla flotante, para 3 personas'],
  [3, 'Bachué', 'bachue', 400000, 'zona BBQ y vista al bosque nativo'],
  [4, 'Luna Chía', 'luna-chia', 420000, 'vista panorámica al valle de Chinauta'],
  [5, 'Chiminichagua', 'chiminichagua', 450000, 'balcón privado y zona BBQ'],
  [6, 'Xue Sol', 'xue-sol', 450000, 'malla de descanso y vista panorámica a la montaña'],
];

export const DOME_PAGES: DomePageInfo[] = DOMES.map(([domeId, name, slug, price, detail]) => ({
  domeId, price, name: `Domo ${name}`, tab: `domo-${domeId}`, path: `/domos/${slug}`,
  title: `Domo ${name} con jacuzzi privado en Chinauta | Eco Glamping`,
  description: `Domo ${name} en Eco Glamping Chinauta, Fusagasugá: jacuzzi privado, ${detail}. Desde $${price.toLocaleString('es-CO')} la noche, con desayuno.`,
  heading: `Domo ${name}: glamping con jacuzzi privado en Chinauta`,
  text: `Jacuzzi privado, ${detail}. Baño privado y desayuno campesino incluido.`,
}));

export const SEO_PAGES: SeoPage[] = [...DOME_PAGES, ...SECTION_PAGES];

export const pathForTab = (tab: string): string => SEO_PAGES.find((p) => p.tab === tab)?.path ?? '/';
export const tabForPath = (pathname: string): string | null => {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return SEO_PAGES.find((p) => p.path === clean)?.tab ?? null;
};

/** Ficha del negocio para Google. La ubicación exacta (coordenadas) se agrega cuando el dueño la confirme. */
export const BUSINESS_SCHEMA = {
  '@context': 'https://schema.org',
  '@type': 'LodgingBusiness',
  name: 'Eco Glamping Chinauta',
  description: 'Glamping con seis domos con jacuzzi privado en Chinauta, Fusagasugá, Cundinamarca.',
  url: '/',
  telephone: '+573242969426',
  email: 'ecoglampingventas@gmail.com',
  priceRange: 'COP 350.000 - 450.000',
  numberOfRooms: 6,
  petsAllowed: true,
  checkinTime: '15:00',
  checkoutTime: '11:00',
  address: {
    '@type': 'PostalAddress',
    addressLocality: 'Chinauta, Fusagasugá',
    addressRegion: 'Cundinamarca',
    addressCountry: 'CO',
  },
  amenityFeature: ['Jacuzzi privado', 'Desayuno campesino incluido', 'Zona BBQ', 'Parqueadero gratis', 'Baño privado', 'Se aceptan mascotas']
    .map((name) => ({ '@type': 'LocationFeatureSpecification', name, value: true })),
};
