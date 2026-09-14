import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwind from '@astrojs/tailwind';
import vercel from '@astrojs/vercel/serverless';

// PromosApp - SSR obligatorio: la Home necesita sesión del usuario (favoritos,
// "soy vendedor", etc.) y resultados geolocalizados por ciudad en el request.
export default defineConfig({
  output: 'server',
  adapter: vercel({
    webAnalytics: { enabled: true },
    // Los headers de cache reales los seteamos por-ruta (ver src/pages/api/promos.ts
    // y src/pages/index.astro) porque cada ruta tiene una política distinta.
  }),
  integrations: [
    react(),
    tailwind({ applyBaseStyles: false }),
  ],
  server: { port: 4321 },
});
