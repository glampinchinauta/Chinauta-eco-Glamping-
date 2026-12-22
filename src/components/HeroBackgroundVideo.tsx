import React, { useEffect, useRef, useState } from 'react';

/**
 * Video de fondo de la portada (sin sonido). Se carga la versión vertical en celular y la
 * horizontal en computador. Con "reducir movimiento" no se carga y queda la foto de fondo.
 */
export const HeroBackgroundVideo: React.FC = () => {
  const ref = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const portrait = window.matchMedia('(orientation: portrait)');
    const pick = () => setSrc(`/assets/videos/fondo-${portrait.matches ? 'vertical' : 'horizontal'}.mp4`);
    pick();
    portrait.addEventListener('change', pick);
    return () => portrait.removeEventListener('change', pick);
  }, []);

  // Se pausa cuando no está en pantalla (ahorra datos y batería).
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.muted = true;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) video.play().catch(() => {});
      else video.pause();
    });
    observer.observe(video);
    return () => observer.disconnect();
  }, [src]);

  if (!src) return null;
  return (
    <video
      ref={ref}
      aria-hidden
      className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-1000 ${ready ? 'opacity-100' : 'opacity-0'}`}
      src={src}
      muted
      loop
      autoPlay
      playsInline
      preload="auto"
      onPlaying={() => setReady(true)}
    />
  );
};
