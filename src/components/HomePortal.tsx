import React, { useEffect, useState, useRef } from 'react';
import { Dome } from '../types';
import { 
  Compass, Calendar, MapPin, Sparkles, Wifi, Coffee, Waves, Flame, 
  Star, ChevronRight, CheckCircle2, X, ChevronLeft, Maximize2, Camera, 
  Plus, Play, ImagePlus, CheckCircle, Users, Heart, ShieldCheck, Wine
} from 'lucide-react';
import { TestimonialsSection } from './TestimonialsSection';
import { WeatherWidget } from './WeatherWidget';
import { FoodMenuSection } from './FoodMenuSection';
import { ImageCarousel } from './ImageCarousel';
import { LocationPhotos } from './LocationPhotos';
import { BochicaCarousel } from './BochicaCarousel';
import { HuitacaVideoCard } from './HuitacaVideoCard';
import { DomeMediaCard } from './DomeMediaCard';
import { MediaGallery } from './MediaGallery';
import { ResponsivePicture } from './ResponsivePicture';
import { useStages } from '../lib/useStages';
import { DOME_PAGES } from '../config/seoPages';
import { getDomeImages, DEFAULT_DOMES } from '../utils/domeImages';
import { useLanguage } from '../context/LanguageContext';
import { BarSection } from './BarSection';
import { WalkNotice } from './WalkNotice';
import { motion, useScroll, useSpring, useTransform, type Variants } from 'framer-motion';
import { Reveal, RevealGroup, RevealItem } from './motion/Reveal';
import { Words, Fireflies, Marquee } from './motion/Effects';
import { HeroVideo } from './HeroVideo';
import { HeroBackgroundVideo } from './HeroBackgroundVideo';
import { getResponsiveImageData } from '../utils/imageUtils';
import regeneratedDome2Image from '../assets/images/regenerated_image_1790617455020.jpg';
import bochicaRomanticDecor from '../assets/images/bochica_romantic_decor_1790618007934.jpg';
import bochicaJacuzziDeck from '../assets/images/bochica_jacuzzi_deck_1790618019311.jpg';
import bochicaSunsetView from '../assets/images/bochica_sunset_view_1790617981274.jpg';
import chinautaDeckAsoleadoras from '../assets/images/chinauta_deck_asoleadoras_1790624838157.jpg';
import chinautaRomanticDomeNight from '../assets/images/chinauta_romantic_dome_night_1790624852355.jpg';

interface HomePortalProps {
  onOpenBooking: (domeId?: number) => void;
  onNavigateTab: (tab: string) => void;
}

const heroContainer: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.14, delayChildren: 0.15 } },
};
const heroItem: Variants = {
  hidden: { opacity: 0, y: 26 },
  show: { opacity: 1, y: 0, transition: { duration: 0.9, ease: [0.22, 1, 0.36, 1] as const } },
};

export const HomePortal: React.FC<HomePortalProps> = ({ onOpenBooking, onNavigateTab }) => {
  const { t, language } = useLanguage();
  const [domes, setDomes] = useState<Dome[]>(DEFAULT_DOMES);
  const [loading, setLoading] = useState(false);
  const stage = useStages(5); // lo que está más abajo se arma por partes, después de la portada
  // Progreso de lectura y parallax: se calculan fuera de React (sin re-render en cada scroll).
  const heroRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll();
  const progressX = useSpring(scrollYProgress, { stiffness: 120, damping: 24, mass: 0.4 });
  const { scrollYProgress: heroProgress } = useScroll({ target: heroRef, offset: ['start start', 'end start'] });
  const heroImageY = useTransform(heroProgress, [0, 1], ['0%', '18%']);
  const heroTextY = useTransform(heroProgress, [0, 1], ['0%', '-8%']);
  const heroFade = useTransform(heroProgress, [0, 0.8], [1, 0.2]);

  // Real uploaded videos for Domes (Domos 1, 3, 5 and custom uploaded)
  const [domeVideos, setDomeVideos] = useState<Record<number, string>>({
    1: '/assets/videos/domo_1_user_video.mp4',
    2: '/assets/videos/domo_2_user_video.mp4',
    3: '/assets/videos/domo_3_user_video.mp4',
    4: '/assets/videos/domo_4_user_video.mp4',
    5: '/assets/videos/domo_5_user_video.mp4',
    6: '/assets/videos/domo_6_user_video.mp4'
  });
  const [videoError, setVideoError] = useState(false);

  const handleVideoUpload = (domeId: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      setDomeVideos(prev => ({ ...prev, [domeId]: url }));
    }
  };

  useEffect(() => {
    fetch('/api/domes')
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data) && data.length > 0) {
          // Sync videos from server
          const serverVideos: Record<number, string> = {
            1: '/assets/videos/domo_1_user_video.mp4',
            2: '/assets/videos/domo_2_user_video.mp4',
            3: '/assets/videos/domo_3_user_video.mp4',
            4: '/assets/videos/domo_4_user_video.mp4',
            5: '/assets/videos/domo_5_user_video.mp4',
            6: '/assets/videos/domo_6_user_video.mp4'
          };
          data.forEach((d: any) => {
            if (d.video_url) {
              serverVideos[d.id] = d.video_url;
            }
          });
          setDomeVideos(serverVideos);

          // Merge API data with default domes to ensure complete fields
          const merged = DEFAULT_DOMES.map(def => {
            const serverDome = data.find((d: any) => d.id === def.id || d.code === def.code);
            if (!serverDome) return def;
            return {
              ...def,
              ...serverDome,
              images: Array.isArray(serverDome.images) && serverDome.images.length > 0 
                ? serverDome.images 
                : def.images
            };
          });
          setDomes(merged);
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="space-y-20 pb-20 relative"
    >
      {/* Slim Scroll Reading Progress Bar */}
      <div className="fixed top-0 left-0 right-0 h-1 bg-slate-200/50 z-50 pointer-events-none">
        <motion.div className="h-full origin-left bg-emerald-500" style={{ scaleX: progressX }} />
      </div>
      
      {/* Hero Section */}
      <section ref={heroRef} className="relative min-h-[85vh] flex items-center justify-center bg-slate-950 overflow-hidden">
        {/* Background image with subtle dark overlay */}
        <motion.div className="absolute inset-0 z-0 opacity-55 will-change-transform" style={{ y: heroImageY }} initial={{ scale: 1.12 }} animate={{ scale: 1 }} transition={{ duration: 2.4, ease: [0.22, 1, 0.36, 1] }}>
          <ResponsivePicture
            src={chinautaRomanticDomeNight}
            alt="Eco Glamping Chinauta - Pareja bajo las estrellas"
            sizes="100vw"
            loading="eager"
            fetchPriority="low"
            decoding="async"
            className="w-full h-full object-cover scale-105"
            pictureClassName="w-full h-full block"
          />
        </motion.div>
        {/* Video de fondo sobre la foto: la foto queda como respaldo mientras carga */}
        {/* Máximo una pantalla de alto: en celular la portada es más larga y el video se vería muy acercado */}
        <div
          className="absolute inset-x-0 top-0 h-full max-h-[100svh] z-0 opacity-60 lg:opacity-70"
          style={{ maskImage: 'linear-gradient(to bottom, #000 75%, transparent)' }}
        >
          <HeroBackgroundVideo />
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/40 to-transparent z-0"></div>
        {/* Destellos suaves que flotan sobre el cielo estrellado */}
        <div aria-hidden className="egc-aurora absolute inset-0 z-0 pointer-events-none" />
        <Fireflies />

        <div className="relative z-10 w-full max-w-7xl mx-auto px-4 py-12 grid gap-10 items-center lg:grid-cols-[minmax(0,1fr)_300px]">
        <motion.div
          className="egc-legible text-center space-y-8"
          style={{ y: heroTextY, opacity: heroFade }}
          variants={heroContainer}
          initial="hidden"
          animate="show"
        >
          <motion.div variants={heroItem} className="inline-flex items-center space-x-2 px-4 py-2 rounded-full bg-slate-950/70 border border-emerald-500/40 text-emerald-300 text-xs sm:text-sm font-semibold backdrop-blur-md">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            <span>{t('hero.badge')}</span>
          </motion.div>

          <motion.h1 variants={heroItem} className="text-4xl sm:text-6xl lg:text-7xl font-bold tracking-tight text-white">
            <Words key={t('hero.title_p1')} text={t('hero.title_p1')} delay={0.3} /> <br />
            <Words key={t('hero.title_p2')} text={t('hero.title_p2')} delay={0.6} wordClassName="egc-shine" />
          </motion.h1>

          <motion.p variants={heroItem} className="max-w-2xl mx-auto text-base sm:text-xl text-white font-medium leading-relaxed">
            {t('hero.desc')}
          </motion.p>

          <motion.div variants={heroItem} className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
            <button
              onClick={() => onOpenBooking()}
              className="egc-press w-full sm:w-auto px-8 py-4 rounded-2xl text-base font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 shadow-xl shadow-emerald-900/40 transition-all hover:-translate-y-0.5 hover:shadow-emerald-500/30"
            >
              {t('hero.book_btn')}
            </button>
            <button
              onClick={() => onNavigateTab('availability')}
              className="egc-press w-full sm:w-auto px-8 py-4 rounded-2xl text-base font-semibold text-white bg-slate-950/55 hover:bg-slate-950/75 border border-white/40 backdrop-blur-md transition-all hover:-translate-y-0.5"
            >
              {t('hero.check_btn')}
            </button>
          </motion.div>

          {/* Quick stats */}
          <motion.div variants={heroItem} className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-12 max-w-3xl mx-auto border-t border-white/10">
            <div className="text-center">
              <p className="text-2xl sm:text-3xl font-bold text-emerald-400">{t('stats.domes_count')}</p>
              <p className="text-xs font-semibold text-slate-100 uppercase tracking-wider mt-1">{t('stats.domes_label')}</p>
            </div>
            <div className="text-center">
              <p className="text-2xl sm:text-3xl font-bold text-teal-400">{t('stats.nature_count')}</p>
              <p className="text-xs font-semibold text-slate-100 uppercase tracking-wider mt-1">{t('stats.nature_label')}</p>
            </div>
            <div className="text-center">
              <p className="text-2xl sm:text-3xl font-bold text-emerald-400">{t('stats.rating_count')}</p>
              <p className="text-xs font-semibold text-slate-100 uppercase tracking-wider mt-1">{t('stats.rating_label')}</p>
            </div>
            <div className="text-center">
              <p className="text-2xl sm:text-3xl font-bold text-teal-400">{t('stats.service_count')}</p>
              <p className="text-xs font-semibold text-slate-100 uppercase tracking-wider mt-1">{t('stats.service_label')}</p>
            </div>
          </motion.div>
        </motion.div>
        <HeroVideo language={language} />
        </div>
      </section>

      {/* Cinta en movimiento */}
      <div className="!mt-0">
        <Marquee items={language === 'en'
          ? ['Private jacuzzi', 'Starry nights', 'Campfire', 'Mountain views', 'Geodesic domes', 'Romantic dinners']
          : ['Jacuzzi privado', 'Noches de estrellas', 'Fogata', 'Vista a la montaña', 'Domos geodésicos', 'Cenas románticas']} />
      </div>

      {stage >= 1 && (<>
      {/* Weather Widget Section */}
      <Reveal as="section" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <WeatherWidget />
      </Reveal>

      {/* Domes Showcase */}
      <section className="relative overflow-hidden bg-slate-950 py-20">
        {/* Cielo estrellado y destellos detrás de los domos */}
        <div aria-hidden className="egc-stars absolute inset-0 pointer-events-none" />
        <div aria-hidden className="egc-aurora absolute inset-0 pointer-events-none" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal className="text-center max-w-3xl mx-auto space-y-4 mb-16">
          <div className="inline-flex items-center space-x-2 px-3.5 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-xs font-bold tracking-wide uppercase">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            <span>{language === 'en' ? 'Exclusive Stays' : 'Hospedaje Exclusivo'}</span>
          </div>
          <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight">
            <span className="egc-shine">{language === 'en' ? 'Our Six Ancestral Domes' : 'Nuestros Seis Domos Ancestrales'}</span>
          </h2>
          <p className="text-slate-300 text-base sm:text-lg leading-relaxed">
            {language === 'en'
              ? 'Inspired by the sacred forces of nature and Muisca mythology. Each dome features a private open-air hot jacuzzi, solarium deck, romantic decor, and panoramic mountain views.'
              : 'Inspirados en las fuerzas sagradas de la naturaleza y la mitología muisca. Cada domo cuenta con jacuzzi privado al aire libre, deck solárium, ambiente romántico y vista panorámica a las montañas de Chinauta.'}
          </p>
        </Reveal>

        {loading ? (
          <div className="text-center py-12 text-slate-300 font-medium">{t('domes.loading')}</div>
        ) : (
          <RevealGroup stagger={0.12} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {domes.map(dome => (
              <RevealItem key={dome.id} distance={70} className="egc-card rounded-3xl overflow-hidden flex flex-col hover:-translate-y-2.5 transition-[transform,box-shadow] duration-500 ease-out group">
                <DomeMediaCard
                  dome={dome}
                  onOpenBooking={() => onOpenBooking(dome.id)}
                />

                <div className="p-6 sm:p-7 flex-1 flex flex-col justify-between space-y-5">
                  <div className="space-y-3">
                    {/* Header: Name, Code, Capacity */}
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider block mb-1">
                          {dome.code}
                        </span>
                        <h4 className="text-2xl font-extrabold text-slate-900 group-hover:text-emerald-700 transition-colors">
                          <a
                            href={DOME_PAGES.find((p) => p.domeId === Number(dome.id))?.path || '/'}
                            onClick={(e) => {
                              if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                              e.preventDefault();
                              onNavigateTab(`domo-${dome.id}`);
                              window.scrollTo({ top: 0 });
                            }}
                          >
                            {dome.name}
                          </a>
                        </h4>
                      </div>
                      <span className="inline-flex items-center space-x-1 text-xs font-semibold text-slate-700 bg-slate-100 px-3 py-1.5 rounded-full border border-slate-200/80 whitespace-nowrap">
                        <Users className="w-3.5 h-3.5 text-emerald-600" />
                        <span>{dome.capacity} {dome.capacity === 1 ? (language === 'en' ? 'Guest' : 'Persona') : (language === 'en' ? 'Guests' : 'Personas')}</span>
                      </span>
                    </div>

                    {/* Price */}
                    <div className="flex items-baseline space-x-1.5 pt-1">
                      <span className="text-2xl font-black text-emerald-600">
                        ${dome.price_per_night?.toLocaleString('es-CO')}
                      </span>
                      <span className="text-xs font-semibold text-slate-500">
                        COP / {language === 'en' ? 'night' : 'noche'}
                      </span>
                    </div>

                    {/* Description */}
                    <p className="text-slate-600 text-sm leading-relaxed">
                      {dome.description}
                    </p>

                    {/* Amenities & Features */}
                    <div className="pt-2">
                      <div className="text-xs text-slate-500 flex flex-wrap gap-1.5">
                        {dome.features.split(',').map((feature, idx) => (
                          <span
                            key={idx}
                            className="bg-emerald-50/80 text-emerald-800 text-[11px] font-medium px-2.5 py-1 rounded-lg border border-emerald-100"
                          >
                            ✨ {feature.trim()}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Footer Actions: Availability & Book CTA */}
                  <div className="pt-5 border-t border-slate-100 flex items-center justify-between gap-3">
                    <span className={`text-xs px-3 py-1.5 rounded-full font-bold flex items-center space-x-1.5 ${
                      dome.status === 'Disponible' 
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' 
                        : 'bg-rose-100 text-rose-800 border border-rose-200'
                    }`}>
                      <span className={`w-2 h-2 rounded-full ${dome.status === 'Disponible' ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`}></span>
                      <span>{dome.status === 'Disponible' ? (language === 'en' ? 'Available' : 'Disponible') : (language === 'en' ? 'Unavailable' : dome.status)}</span>
                    </span>

                    <button
                      type="button"
                      onClick={() => onOpenBooking(dome.id)}
                      className="inline-flex items-center justify-center space-x-1.5 px-4 sm:px-5 py-2.5 min-h-11 rounded-2xl text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 transition-all shadow-md shadow-emerald-700/20 active:scale-95 cursor-pointer egc-glow"
                    >
                      <span>{language === 'en' ? 'Book Dome' : 'Reservar Domo'}</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </RevealItem>
            ))}
          </RevealGroup>
        )}
        </div>
      </section>

      </>)}

      {stage >= 2 && (<>
      {/* Dedicated Interactive Photo & Video Gallery Component */}
      <Reveal as="section" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <MediaGallery onOpenBooking={onOpenBooking} />
      </Reveal>

      </>)}

      {stage >= 3 && (<>
      {/* Food Menu Section */}
      <Reveal as="section" distance={20} className="bg-slate-50/50 py-12 border-y border-slate-200/60">
        <FoodMenuSection onOpenBooking={onOpenBooking} />
      </Reveal>

      {/* Drinks & liquor (charged separately), right after the food */}
      <BarSection />

      </>)}

      {stage >= 4 && (<>
      {/* Services & Amenities */}
      <section className="bg-slate-900 text-white py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <Reveal className="text-center max-w-3xl mx-auto space-y-4 mb-16">
            <h2 className="text-xs uppercase tracking-widest text-emerald-400 font-bold">Comodidades</h2>
            <h3 className="text-3xl sm:text-4xl font-bold text-white">Una Experiencia Todo Incluido</h3>
            <p className="text-slate-300 text-base">
              Diseñado para ofrecer el máximo descanso, privacidad y desconexión en medio de la naturaleza de Chinauta.
            </p>
          </Reveal>

          <RevealGroup className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6">
            <RevealItem className="glass-dark p-6 rounded-2xl border border-slate-800 space-y-4 transition-[transform,border-color] duration-500 hover:-translate-y-1.5 hover:border-emerald-500/40">
              <div className="egc-float w-12 h-12 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                <Waves className="w-6 h-6" />
              </div>
              <h4 className="text-lg font-bold text-white">Jacuzzis de Hidromasaje</h4>
              <p className="text-slate-400 text-sm">Jacuzzis privados de hidromasaje en deck al aire libre con vista a las montañas.</p>
            </RevealItem>

            <RevealItem className="glass-dark p-6 rounded-2xl border border-slate-800 space-y-4 transition-[transform,border-color] duration-500 hover:-translate-y-1.5 hover:border-emerald-500/40">
              <div className="egc-float w-12 h-12 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                <Coffee className="w-6 h-6" />
              </div>
              <h4 className="text-lg font-bold text-white">Desayuno Campesino</h4>
              <p className="text-slate-400 text-sm">Incluido todas las mañanas, elaborado con ingredientes locales frescos de la región.</p>
            </RevealItem>

            <RevealItem className="glass-dark p-6 rounded-2xl border border-slate-800 space-y-4 transition-[transform,border-color] duration-500 hover:-translate-y-1.5 hover:border-emerald-500/40">
              <div className="egc-float w-12 h-12 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                <Flame className="w-6 h-6" />
              </div>
              <h4 className="text-lg font-bold text-white">Fogata Comunitaria</h4>
              <p className="text-slate-400 text-sm">Los domos no tienen fogata propia: hay una sola fogata comunitaria para todo el glamping, para compartir vino y malvaviscos.</p>
            </RevealItem>

            <RevealItem className="glass-dark p-6 rounded-2xl border border-slate-800 space-y-4 transition-[transform,border-color] duration-500 hover:-translate-y-1.5 hover:border-emerald-500/40">
              <div className="egc-float w-12 h-12 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                <Wine className="w-6 h-6" />
              </div>
              <h4 className="text-lg font-bold text-white">Frigobar en Cada Domo</h4>
              <p className="text-slate-400 text-sm">Nevera pequeña con gaseosas, bebidas alcohólicas y snacks. Todo es consumo aparte: pagas solo lo que tomes. No necesitas traer bebidas.</p>
            </RevealItem>

            <RevealItem className="glass-dark p-6 rounded-2xl border border-slate-800 space-y-4 transition-[transform,border-color] duration-500 hover:-translate-y-1.5 hover:border-emerald-500/40">
              <div className="egc-float w-12 h-12 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                <Sparkles className="w-6 h-6" />
              </div>
              <h4 className="text-lg font-bold text-white">Zona Barbacoa & Desconexión</h4>
              <p className="text-slate-400 text-sm">Zona BBQ y descanso total en medio de la naturaleza (cabañas libres de wifi).</p>
            </RevealItem>
          </RevealGroup>
        </div>
      </section>

      {/* Location & Contact Info */}
      <Reveal as="section" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="glass-card rounded-3xl p-8 sm:p-12 border border-slate-200 grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div className="space-y-6">
            <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-semibold">
              <MapPin className="w-4 h-4 text-emerald-600" />
              <span>{language === 'en' ? 'Prime Location' : 'Ubicación Privilegiada'}</span>
            </div>
            <h3 className="text-3xl font-bold text-slate-900">Chinauta, Fusagasugá, Cundinamarca</h3>
            <p className="text-slate-600 leading-relaxed text-base">
              {language === 'en' ? 'Just 1.5 hours from Bogotá, in the heart of Chinauta\'s mild climate. An oasis of peace, fresh air and majestic mountain landscapes.' : 'A tan solo 1.5 horas de Bogotá, en el corazón del clima templado de Chinauta. Un oasis de paz, aire puro y paisajes montañosos majestuosos.'}
            </p>
            <div className="space-y-3 pt-2">
              <div className="flex items-center space-x-3 text-slate-700 text-sm">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                <span>{language === 'en' ? 'Paved road to the main entrance' : 'Vía pavimentada hasta la entrada principal'}</span>
              </div>
              <div className="flex items-center space-x-3 text-slate-700 text-sm">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                <span>{language === 'en' ? 'Free parking' : 'Parqueadero gratis'}</span>
              </div>
              <div className="flex items-center space-x-3 text-slate-700 text-sm">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                <span>{language === 'en' ? 'Internal ecological trails' : 'Senderos ecológicos internos'}</span>
              </div>
            </div>
            <WalkNotice />

            <div className="pt-4">
              <button
                onClick={() => onNavigateTab('contact')}
                className="px-6 py-3 rounded-xl bg-slate-900 text-white font-medium hover:bg-slate-800 transition-colors"
              >
                Ver Información de Contacto
              </button>
            </div>
          </div>

          <LocationPhotos
            alt="Instalaciones y Entorno Eco Glamping Chinauta"
            defaultImages={[
              '/assets/images/chinauta-ubicacion-1.webp',
              '/assets/images/chinauta-ubicacion-2.webp',
              '/assets/images/chinauta-ubicacion-3.webp',
              '/assets/images/chinauta-ubicacion-4.webp'
            ]}
          />
        </div>
      </Reveal>

      </>)}

      {/* Testimonials Section */}
      {stage >= 5
        ? <Reveal distance={20}><TestimonialsSection /></Reveal>
        : <div aria-hidden className="min-h-[200vh]" /> /* guarda el espacio para que nada salte */}

    </motion.div>
  );
};
