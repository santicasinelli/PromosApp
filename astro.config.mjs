import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import vercel from '@astrojs/vercel';

export default defineConfig({
  output: 'server',
  // La toolbar de desarrollo de Astro se posiciona abajo al centro y tapaba
  // el botón central de Reels de la barra de navegación.
  devToolbar: { enabled: false },
  adapter: vercel({
    webAnalytics: { enabled: true },
  }),
  // Sin esto Astro ignora `X-Forwarded-Host` y arma la URL del request como
  // `https://localhost`; el check CSRF de `checkOrigin` (activo por default)
  // compara contra el header `Origin` del browser y rechazaba con 403 TODO
  // POST/PATCH/DELETE en producción (crear/editar/borrar promos, checkout,
  // etc.). Los dominios de abajo son los hosts que puede responder el server.
  security: {
    allowedDomains: [
      { hostname: 'promosapp.ar', protocol: 'https' },
      { hostname: '**.promosapp.ar', protocol: 'https' },
      { hostname: 'promosapp-scasinellialvarez-3505s-projects.vercel.app', protocol: 'https' },
      { hostname: 'localhost', protocol: 'http' },
    ],
  },
  integrations: [
    react(),
  ],
  vite: {
    resolve: {
      dedupe: ['react', 'react-dom'],
    },
    optimizeDeps: {
      // `leaflet` entra por un import dinámico (ver MapView): si queda librado
      // al descubrimiento tardío, Vite re-optimiza a mitad de la sesión y el
      // chunk viejo (`deps/leaflet.js?v=...`) empieza a responder 504 hasta que
      // se recargue la página. Declarado acá, el chunk siempre existe.
      include: ['react', 'react-dom', 'react/jsx-runtime', 'react-dom/client', 'leaflet'],
    },
  },
  server: { port: 4321 },
});
