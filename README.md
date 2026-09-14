# PromosApp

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
- Perfil de comercio (`/comercio/[id]`) y ajustes de cuenta (`/cuenta/ajustes`) básicos, para que los links del resto de la app no queden rotos.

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
2. Copiá el **Access Token** (de prueba o de producción) a `MP_ACCESS_TOKEN` en `.env`.
3. Para probar pagos en modo sandbox, usá las [tarjetas de prueba de Mercado Pago](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro/additional-content/your-integrations/test/cards) y una cuenta de comprador de test.
4. El webhook necesita ser accesible públicamente — en local podés usar [ngrok](https://ngrok.com/) o similar y setear `PUBLIC_SITE_URL` a esa URL mientras probás.


## Nota sobre geocoding

Los endpoints `/api/geocode` y `/api/geocode-forward` usan Nominatim (OpenStreetMap), gratuito pero limitado a 1 request/segundo y pensado para volúmenes bajos. Para producción con más tráfico, migrar a Google Geocoding API o Mapbox (cambiar solo `src/lib/geocoding.ts` y el endpoint forward).
