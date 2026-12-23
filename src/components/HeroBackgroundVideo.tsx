import React, { useEffect, useRef, useState } from 'react';

type Orientation = 'vertical' | 'horizontal';

/**
 * Video de fondo de la portada (sin sonido): versión vertical en celular y horizontal en computador.
 * Primero se ve su primera imagen (muy liviana y precargada en index.html) y el video empieza cuando
 * la página ya terminó de cargar. Con "reducir movimiento" no se carga y queda la foto de fondo.
 */
export const HeroBackgroundVideo: React.FC = () => {
  const ref = useRef<HTMLVideoElement>(null);
  const [enabled] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [orientation, setOrientation] = useState<Orientation>(() =>
    window.matchMedia('(orientation: portrait)').matches ? 'vertical' : 'horizontal');
  const [loadVideo, setLoadVideo] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const portrait = window.matchMedia('(orientation: portrait)');
    const pick = () => setOrientation(portrait.matches ? 'vertical' : 'horizontal');
    portrait.addEventListener('change', pick);
    let timer = 0;
    const start = () => { timer = window.setTimeout(() => setLoadVideo(true), 1200); };
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start, { once: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('load', start);
      portrait.removeEventListener('change', pick);
    };
  }, [enabled]);

  // Se pausa cuando no está en pantalla (ahorra datos y batería).
  useEffect(() => {
    const video = ref.current;
    if (!video || !loadVideo) return;
    video.muted = true;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) video.play().catch(() => {});
      else video.pause();
    });
    observer.observe(video);
    return () => observer.disconnect();
  }, [loadVideo, orientation]);

  if (!enabled) return null;
  return (
    <video
      ref={ref}
      aria-hidden
      className="absolute inset-0 h-full w-full object-cover"
      poster={`/assets/videos/fondo-${orientation}-portada.webp`}
      src={loadVideo ? `/assets/videos/fondo-${orientation}-ligero.mp4` : undefined}
      muted
      loop
      playsInline
      preload="auto"
    />
  );
};
