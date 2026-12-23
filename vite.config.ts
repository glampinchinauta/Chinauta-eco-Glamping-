import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';
import { BUSINESS_SCHEMA, SEO_PAGES } from './src/config/seoPages';

// Dirección pública del sitio: SITE_URL si está definida; si no, el dominio oficial.
// Sirve para las vistas previas en redes, el mapa del sitio (sitemap.xml) y robots.txt sin escribir el dominio a mano.
const siteUrl = (() => {
  const raw = process.env.SITE_URL || 'https://www.ecoglamping.app';
  return raw.replace(/\/+$/, '');
})();

function seoFiles(): Plugin {
  const pages = ['/', ...SEO_PAGES.map((p) => p.path), '/?legal=terminos', '/?legal=privacidad', '/?legal=reembolsos', '/?legal=cookies'];
  return {
    name: 'seo-files',
    transformIndexHtml: (html) => html.replaceAll('%SITE_URL%', siteUrl).replace('</head>',
      `  <script type="application/ld+json" id="seo-structured-data">${JSON.stringify({ ...BUSINESS_SCHEMA, url: `${siteUrl}/`, image: `${siteUrl}/assets/images/og-chinauta.jpg` })}</script>\n  </head>`),
    // Un HTML por página (/menu, /masajes…) con su propio título, descripción y texto.
    writeBundle(options) {
      const dir = options.dir || 'dist';
      const home = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
      const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
      for (const page of SEO_PAGES) {
        const html = home
          .replace(/<title>.*?<\/title>/, () => `<title>${esc(page.title)}</title>`)
          .replace(/(<meta name="description" content=")[^"]*/, (_m, a) => a + esc(page.description))
          .replace(/(<meta property="og:title" content=")[^"]*/, (_m, a) => a + esc(page.title))
          .replace(/(<meta property="og:description" content=")[^"]*/, (_m, a) => a + esc(page.description))
          .replace(/(<link rel="canonical" href=")[^"]*/, (_m, a) => a + siteUrl + page.path)
          .replace(/\s*<link rel="preload" as="image"[^>]*>/g, '')
          .replace(/<div id="root">[\s\S]*?<\/picture>\s*<\/div>\s*<\/div>/, () => `<div id="root"><main style="max-width:60rem;margin:0 auto;padding:7rem 1.5rem"><h1>${esc(page.heading)}</h1><p>${esc(page.text)}</p></main></div>`);
        fs.mkdirSync(path.join(dir, page.path), { recursive: true });
        fs.writeFileSync(path.join(dir, page.path, 'index.html'), html);
      }
    },
    generateBundle() {
      const robots = ['User-agent: *', 'Allow: /', 'Disallow: /api/', ...(siteUrl ? [`Sitemap: ${siteUrl}/sitemap.xml`] : [])].join('\n') + '\n';
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robots });
      if (siteUrl) {
        const urls = pages.map((p) => `  <url><loc>${siteUrl}${p.replace(/&/g, '&amp;')}</loc></url>`).join('\n');
        this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n` });
      }
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), seoFiles()],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
