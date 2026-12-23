import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';

/** Video de presentación en la portada: arranca solo y sin sonido; la persona decide si lo escucha. */
export const HeroVideo: React.FC<{ language: string }> = ({ language }) => {
  const ref = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const still = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Se pausa cuando no está en pantalla (ahorra datos y batería).
  useEffect(() => {
    const video = ref.current;
    if (!video || still) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) video.play().catch(() => {});
      else video.pause();
    }, { threshold: 0.25 });
    observer.observe(video);
    return () => observer.disconnect();
  }, [still]);

  const toggleSound = () => {
    const video = ref.current;
    if (!video) return;
    video.muted = !muted;
    if (muted) video.currentTime = 0; // al activar el sonido se ve desde el principio
    video.play().catch(() => {});
    setMuted(!muted);
  };

  const soundLabel = muted
    ? (language === 'en' ? 'Turn sound on' : 'Activar sonido')
    : (language === 'en' ? 'Mute' : 'Silenciar');

  return (
    <div className="relative mx-auto w-full max-w-[300px] aspect-[9/16] rounded-[2rem] overflow-hidden border-2 border-emerald-400/40 shadow-2xl shadow-emerald-500/25 bg-slate-900">
      <video
        ref={ref}
        className="h-full w-full object-cover"
        src="/assets/videos/chinauta-presentacion-ligero.mp4"
        poster="/assets/videos/chinauta-presentacion.webp"
        muted
        loop
        playsInline
        preload={still ? 'metadata' : 'none'}
        controls={still}
        aria-label={language === 'en' ? 'Eco Glamping Chinauta presentation video' : 'Video de presentación de Eco Glamping Chinauta'}
      />
      {!still && (
        <button
          type="button"
          onClick={toggleSound}
          className="egc-press absolute bottom-3 right-3 inline-flex items-center gap-2 min-h-11 px-4 rounded-full bg-slate-950/75 text-white text-xs font-semibold backdrop-blur-md"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          {soundLabel}
        </button>
      )}
    </div>
  );
};
