import React, { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';

const EASE = [0.22, 1, 0.36, 1] as const;

/** Titular que sube palabra por palabra. */
export const Words: React.FC<{ text: string; delay?: number; wordClassName?: string }> = ({ text, delay = 0, wordClassName = '' }) => (
  <motion.span initial="hidden" animate="show" transition={{ staggerChildren: 0.11, delayChildren: delay }}>
    {text.split(' ').map((word, i) => (
      <React.Fragment key={`${word}-${i}`}>
        <motion.span
          className="inline-block whitespace-nowrap"
          variants={{ hidden: { opacity: 0, y: '0.6em' }, show: { opacity: 1, y: '0em' } }}
          transition={{ duration: 0.9, ease: EASE }}
        >
          <span className={wordClassName}>{word}</span>
        </motion.span>{' '}
      </React.Fragment>
    ))}
  </motion.span>
);

/** Luciérnagas que flotan y titilan sobre la portada. Se detienen fuera de pantalla y con "reducir movimiento". */
export const Fireflies: React.FC = () => {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let w = 0, h = 0, frame = 0, visible = true;
    let flies: { x: number; y: number; vx: number; vy: number; r: number; phase: number }[] = [];

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      flies = Array.from({ length: w < 768 ? 22 : 55 }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.3,
        vy: -0.08 - Math.random() * 0.22,
        r: 0.8 + Math.random() * 1.8,
        phase: Math.random() * Math.PI * 2,
      }));
    };

    const draw = (time: number) => {
      ctx.clearRect(0, 0, w, h);
      for (const f of flies) {
        f.x = (f.x + f.vx + Math.sin(time / 1400 + f.phase) * 0.18 + w) % w;
        f.y = (f.y + f.vy + h) % h;
        const glow = 0.35 + 0.65 * Math.abs(Math.sin(time / 900 + f.phase));
        ctx.fillStyle = `rgba(253, 230, 138, ${glow * 0.18})`;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(254, 249, 195, ${glow})`;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      frame = visible ? requestAnimationFrame(draw) : 0;
    };

    resize();
    frame = requestAnimationFrame(draw);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !frame) frame = requestAnimationFrame(draw);
    });
    observer.observe(canvas);
    window.addEventListener('resize', resize);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />;
};

/** Cinta de palabras en desplazamiento continuo. */
export const Marquee: React.FC<{ items: string[] }> = ({ items }) => (
  <div aria-hidden className="overflow-hidden whitespace-nowrap bg-slate-950 border-y border-emerald-500/20 py-4 sm:py-6">
    <div className="egc-marquee flex w-max">
      {[0, 1].map(copy => (
        <span key={copy} className="flex shrink-0 items-center">
          {items.map(item => (
            <span key={item} className="flex items-center text-2xl sm:text-4xl font-bold tracking-tight text-white/90">
              <span className="px-6 sm:px-10">{item}</span>
              <span className="text-emerald-400 text-sm">✦</span>
            </span>
          ))}
        </span>
      ))}
    </div>
  </div>
);
