# PromosApp

**[Descubrir](./DESCUBRIR.md)** · Feed vertical, recomendaciones y métricas de canjes. Para recorrerlo localmente, ejecutá `npm run demo` y abrí [Descubrir](http://127.0.0.1:4321/descubrir).

**Tandil y canjes confirmados** · Consultá [el informe de la rama](./INFORME-TANDIL.md) para ver los cambios, las pruebas y la configuración de ensayo. Las secciones de pagos, suscripciones y planes que siguen son históricas. En esta versión el alta y las publicaciones son gratis. Solo los canjes confirmados generan una comisión para el comercio.

Marketplace hiperlocal de promociones. Astro (SSR) + Supabase (PostGIS) + Tailwind + Vercel + Mercado Pago.


### ✅ Fase 1 — Setup, schema, auth base, onboarding
- Proyecto Astro SSR + Tailwind + adapter Vercel.
- Schema completo de Supabase con PostGIS, RLS, función `nearby_promos`.
- Cliente Supabase (browser/server) + middleware de sesión.
- Gatekeeper de ubicación (`CityGate.tsx`): geolocalización o ciudad manual, obligatorio antes de ver la Home.
- HomeScreen: header rojo, filtros, categorías, secciones (exclusivas/destacadas/cercanas/todas/favoritas).
- Drawer lateral de PromoView.
- **Estrategia de caché ya resuelta correctamente**: el shell de `/` es público y cacheable para cualquiera; los listados que varían por ciudad (`/api/promos`) y lo que depende de sesión (`/api/favorites`) se piden desde el cliente a sus propios endpoints, cada uno con su propia política de `Cache-Control`. Evita el bug de cachear datos personalizados o de mezclar ciudades entre sí.

### ✅ Fase 2 — Auth completo, MapScreen, Buscador
- Login/Registro con Email+Password y Google OAuth, checkbox "Soy vendedor" que despliega alta de comercio (con geocoding automático de la dirección).
- MapScreen con Leaflet, pines por ciudad, preview + "Ver más" que abre el Drawer.
- Buscador por palabra clave o nombre de comercio, con filtro de categoría.
- Perfil de comercio (`/comercio/[id]`) y perfil de usuario (`/cuenta/perfil`) básicos, para que los links del resto de la app no queden rotos.

### ✅ Fase 3 — Dashboard del vendedor
- Alta de comercio para usuarios existentes que todavía no son vendedores (`/seller/nuevo-comercio`).
- Dashboard (`/seller/dashboard`) con pestañas Activas/Borradores/Finalizadas, listado real desde Supabase, borrar publicación.
- Creador de promo split-screen (`/seller/promo/nuevo` y `/seller/promo/[id]`): formulario a la izquierda, preview en vivo (la misma `PromoCardReact` que usa la Home) a la derecha.
- Autoguardado con debounce (~900ms) apenas se entra al creador, ya queda en Borradores. Alerta de `beforeunload` si hay cambios sin guardar.

### ✅ Fase 4 — Checkout + Mercado Pago
- Lógica de precios centralizada en `src/lib/pricing.ts` (Promos Sueltas, upsells, Plan Pro, descuento por combinar publicaciones — este último con un 10% placeholder, ajustalo ahí cuando tengas el número real).
- Carrito de checkout (`/checkout`) con tabs Promos Sueltas / Plan Pro, upsells (Destacar Inicio / Instagram / GOLD) y "agregar otra publicación al carrito".
- Creación de preferencia de pago con el SDK oficial de Mercado Pago (Checkout Pro) en `/api/checkout/create-preference`.
- Webhook (`/api/checkout/webhook`) que verifica el pago contra la API de Mercado Pago (nunca confía en el body del POST entrante) y activa la promo o el Plan Pro correspondiente.
- Atajo sin pasar por Mercado Pago cuando el total da $0 (Plan Pro sin upsells): `/api/checkout/activate-free`, con el límite de 10 promos activas simultáneas.
- Página de retorno (`/checkout/resultado`) para success/failure/pending.

### ⏳ Fase 5 — Pulido y deploy (siguiente)
- Ajustes de filtro funcionales, botón de favorito (♥) directo desde la Home/Drawer, imágenes de perfil/portada de comercio (subida real, hoy es una URL de texto), deploy a Vercel + variables de entorno de producción, y validar el header `x-signature` del webhook de Mercado Pago para producción.

## Configuración de Mercado Pago

1. Creá una aplicación en https://www.mercadopago.com.ar/developers/panel
2. Copiá el **Access Token de producción** a `MP_ACCESS_TOKEN` y la **Public Key** a `PUBLIC_MP_PUBLIC_KEY` en `.env`.
3. Para probar en modo sandbox, copiá las **credenciales de prueba** de esa misma aplicación (Panel → Tus integraciones → tu aplicación → *Credenciales de prueba*) a `TEST_MP_ACCESS_TOKEN` y `PUBLIC_TEST_MP_PUBLIC_KEY`. Ojo: las credenciales de prueba del panel nuevo también empiezan con `APP_USR-`, no con `TEST-`. Con `TEST_MP_ACCESS_TOKEN` seteado el backend usa esas credenciales y manda al comprador a `sandbox_init_point` (el `init_point` de producción apunta a `www.mercadopago.com.ar`). Las credenciales reales quedan intactas; para volver a producción alcanza con vaciar o borrar esas dos variables. Las mismas variables van en las Environment Variables de Vercel — y hay que **redeployar**, porque Astro inlinea las variables en el build (el webhook de producción es el que acredita los pagos, así que producción también tiene que correr con las de prueba mientras se testea).
   - `live_mode` **no** sirve como indicador de sandbox: con estas credenciales Mercado Pago responde `live_mode: true` incluso pagando por `sandbox.mercadopago.com.ar` (verificado 15/10/2026). Lo que confirma que el pago es de prueba es que el vendedor y el comprador son usuarios de prueba y la tarjeta es la de test (titular `APRO`).
4. Para probar pagos en modo sandbox, usá las [tarjetas de prueba de Mercado Pago](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro/additional-content/your-integrations/test/cards) y una cuenta de comprador de test.
5. El webhook necesita ser accesible públicamente — en local podés usar [ngrok](https://ngrok.com/) o similar y setear `PUBLIC_SITE_URL` a esa URL mientras probás.


## Nota sobre geocoding

Los endpoints `/api/geocode` y `/api/geocode-forward` usan Nominatim (OpenStreetMap), gratuito pero limitado a 1 request/segundo y pensado para volúmenes bajos. Para producción con más tráfico, migrar a Google Geocoding API o Mapbox (cambiar solo `src/lib/geocoding.ts` y el endpoint forward).
