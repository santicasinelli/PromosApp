> Documento histórico. Para la rama de Tandil, ver [informe actualizado](./INFORME-TANDIL.md). La pauta paga y Promos Pro quedaron desactivadas.

# Promos · evolución para Tandil

**Estado al 18 de diciembre de 2026.** Rama local `codex/promos-ahorro`, a partir de `d218b6d`. Apta para revisión técnica y pruebas aisladas. La salida comercial queda pendiente. No se modificó la base alojada ni se activaron cobros, tareas remotas, notificaciones reales o publicaciones en tiendas.

## Auditoría y arquitectura

El repositorio original contiene Astro SSR, React, Tailwind, Supabase Auth, PostGIS, Storage, Checkout Pro de Mercado Pago y un adaptador Vercel. Ya tenía selección de ciudad, filtros, favoritos, Leaflet, alta comercial, programación y panel de Instagram. Los archivos README y README_Database son contexto histórico. En particular el esquema previo de Supabase no se reconstruye desde cero solo con las migraciones versionadas.

- Se actualizó Astro de 5 a 7 y sus adaptadores a raíz de la auditoría de dependencias. Se migró a ClientRouter, se corrigió una etiqueta de cierre en perfil y se tiparon los locales de Astro. El lanzador auxiliar `../Demo-Promos.cjs` del espacio de trabajo ahora resuelve la ubicación de la CLI desde el paquete. Ese cambio queda fuera del repo Git de la app.
- La web conserva los componentes y las rutas históricas. Manrope local, paleta, controles, accesos, ilustración original de la Piedra Movediza y tarjetas se comparten con las nuevas vistas. Se conservó la marca existente porque el adjunto no incluía el logo nuevo. Queda trabajo visual específico en pantallas históricas, sobre todo onboarding, checkout, ayuda y administración.
- El middleware valida el usuario con Supabase antes de usar su identidad. La web envía cookies y el cliente de Expo envía un token Bearer. Las mutaciones de plataforma se procesan en `src/pages/api/plataforma/[accion].ts`. Las credenciales privilegiadas solo corresponden al servidor y al proceso de revisión. En Expo se utiliza SecureStore para sesiones y APIs nativas para cámara, mapas, galería y ubicación.
- El flujo comercial usa el mismo checkout, órdenes, suscripciones de vendedor y cupos. Había una discrepancia entre los $24.999 exhibidos y los $24.900 de la orden. Se mantuvieron $24.900 por 30 días como valor inicial del plan comercial y los límites anteriores de 10. Los precios por día y adicionales se leen de sus tablas originales. Administración configura importes, límites, texto de beneficios y duración del plan comercial. Los paquetes de publicación siguen siendo de 1, 3 y 7 días.
- La suscripción del consumidor tiene su propio estado y facturación dentro de la misma base. El valor tentativo de $5.000 está únicamente en la inicialización de datos y se administra en Gestión. El sello histórico de oferta publicada solo en Promos sigue siendo público. La propiedad `campania.pro` distingue las promociones que requieren membresía y aprobación.
- La oferta agrupa productos en un documento JSONB de la publicación. El primero fija los precios de portada. Texto, foto, descripción, disponibilidad y precios se editan por producto. La ventana y condiciones son de campaña. La búsqueda SQL ahora usa el texto recibido, antes omitido por la última definición de buscar_promos. Al coincidir un producto, el buscador muestra su foto y precio.
- El QR aleatorio de 256 bits y el PIN de ocho dígitos expiran a los tres minutos. Solo se persisten sus HMAC. Una nueva emisión sustituye la anterior. Hay control por cuenta de 15 solicitudes por minuto y firma de la cotización. La base serializa el canje por promoción, valida el vendedor, la sucursal, la membresía, la revisión aprobada, el día argentino, la publicación, la compra mínima y los topes. El consumo del código y el registro del ahorro ocurren en una transacción. Para 2×1 y similares se requieren unidades de igual valor. El comercio sigue siendo responsable de identificar las unidades elegibles y las exclusiones del ticket.
- Mi ahorro separa compras declaradas y canjes verificados. La estimación se muestra al explorar ofertas y no alimenta el historial. El neto mensual descuenta lo efectivamente facturado en el mes. Las estadísticas comerciales cuentan aperturas de detalle, cuentas identificadas únicas, rutas, compartidos, guardados actuales y operaciones confirmadas por separado.
- No se cargaron beneficios ni adhesiones bancarias ficticias. Las combinaciones exigen confirmación para la promoción concreta, comercio, sucursal aplicable, compatibilidad de ambos lados, medio seleccionado, día, vigencia y mínimo. Se calcula primero el descuento del comercio y luego el beneficio sobre el precio rebajado. El saldo bancario real queda sujeto al banco. La herramienta no conoce consumos previos externos.

## Web y base de desarrollo

Usar Node 24 actualizado o una versión compatible con Astro 7 y el borrado de tipos de Node. Las comprobaciones locales se realizaron con Node 26.13.1 y PowerShell. Ejecutar en PromosApp.

```powershell
npm ci
Copy-Item .env.example .env -NoClobber
npm run dev -- --host 127.0.0.1
```

Antes de iniciar la web completa, configurar en .env la URL, clave pública y clave de servicio de **una instancia aislada de desarrollo**. No mezclar claves o datos de producción. El puerto habitual es 4321. Con otro servidor Astro activo, se puede elegir otro puerto con `npm run dev -- --ignore-lock --port 4350`. El acceso por correo y Google utiliza la configuración de redirecciones de Supabase existente. El administrador histórico de Instagram requiere sus propias variables ADMIN. No colocar secretos en variables PUBLIC o EXPO_PUBLIC.

La demo externa que ya existía en esta computadora arranca con `node ../Demo-Promos.cjs`. Usa datos de muestra, únicamente para explorar la web sin cuentas. Carece de base transaccional, perfil y membresías. Una respuesta de servicio sin configurar es esperable en esa demo. El cliente de producción nunca usa datos de muestra como alternativa ante un error.

### Migración propuesta

`supabase/migrations/20261218212737_plataforma_ahorro.sql` se creó con la CLI. Aplicarla únicamente sobre una copia de desarrollo con el esquema y funciones de la versión original, incluido PostGIS, roles Supabase y migraciones anteriores hasta 20261015500000. Revisar el esquema real, exportar un respaldo y aplicar mediante el proceso de migraciones del equipo. Desplegar esta versión de web y SQL de manera coordinada. El checkout anterior escribe órdenes con el rol de cliente y la nueva migración reserva esa escritura al servidor.

1. Añade configuración, revisión, moderación y aprobación a promo, y duración contratada a orden. No borra ni convierte las promociones históricas.
2. Crea tablas ah_ para configuración, facturas, membresía, movimientos, sucursales, códigos, perfiles, seguimientos, avisos, bancos, roles, verificaciones, denuncias, intentos, eventos y auditoría. Habilita RLS y revoca acceso directo de clientes a esas tablas.
3. Añade ah_pago, ah_limitar y ah_canje con ejecución reservada al servicio. Actualiza las lecturas de tarjetas, mapa y búsqueda. La autorización administrativa se consulta en ah_rol en cada solicitud.
4. Para el primer administrador de pruebas, asignar a un usuario ya verificado desde una conexión de base autorizada el rol `admin` en ah_rol. El panel anterior por contraseña no concede ese rol. Los moderadores no tienen acceso a tarifas, facturas ni permisos.
5. Probar las políticas de dos comercios, la visibilidad de borradores y los permisos de Storage. Para revertir en ensayo, restaurar la copia previa y el código correspondiente. No retirar tablas con canjes o facturas sin conservar y reconciliar los registros.

### Recorrido de prueba

| Ruta | Qué comprobar |
| --- | --- |
| / y /buscar | Tandil manual o GPS, categorías, búsqueda individual, descuento y radio |
| /mapa | Marcadores, ubicación y locales adheridos |
| /seller/promo/nuevo | Una publicación con varios productos, orden, precios y autoguardado |
| /gestion | Rol autorizado, aprobación de la revisión vigente y moderación |
| /seller/dashboard | Programación, checkout del comercio y estados |
| /pro y /oferta?id=UUID | Estado de cuenta, condiciones, topes y emisión |
| /caja | QR o PIN, sucursal e importe, cotización y confirmación |
| /ahorro y /metricas | Un solo registro por canje, importes, estadísticas y alertas |
| /bancos | Vigencia, fuente y combinaciones confirmadas |

## Expo

```powershell
Set-Location mobile
npm ci
Copy-Item .env.example .env -NoClobber
npm run check
npx expo start --go
```

Configurar antes de iniciar las tres variables de mobile/.env. EXPO_PUBLIC_API_URL es el origen de la web sin /api y debe ser alcanzable desde el teléfono. Para desarrollo en una red de confianza se puede iniciar Astro con `npm run dev -- --host 0.0.0.0 --port 4350 --ignore-lock` y usar la IP LAN de la computadora. Usar HTTPS en pruebas de integración. El proyecto Supabase y su clave pública deben coincidir con la web. El cliente usa Expo SDK 58. Si el Expo Go instalado no admite la versión o los módulos, usar el perfil development de mobile/eas.json y luego `npx expo start --dev-client`. No se ejecutó EAS Build. Los identificadores ar.promosapp.mobile son tentativos y falta vincular el proyecto EAS, aprovisionar firma, Google Maps, APNs y FCM. El esquema propio es `promos://oferta?id=UUID`. Los enlaces HTTPS compartidos abren la web hasta configurar Universal Links y Android App Links.

El cliente nativo incluye inicio, búsqueda, mapa, Pro, guardados, perfil, historial, alta por correo y flujo de caja. El vendedor puede subir una foto, guardar una oferta pública simple y programar un día sin cargo adicional con plan comercial vigente. La edición múltiple, el alta de sucursales, el checkout con cargo y la gestión completa de alertas y administración siguen en web. Faltan paridad de filtros, OAuth nativo, gestión de cuenta completa y pruebas en dispositivos.

## Integraciones y operación

- El cobro comercial real queda bloqueado por defecto. No habilitarlo sin autorización. Para pruebas, usar solo cuentas y credenciales de sandbox, TEST_MP_ACCESS_TOKEN y PUBLIC_SITE_URL HTTPS de ensayo. El código nuevo impide redirigir al checkout real si falta la URL de sandbox.
- Promos Pro web admite probar un mes y renovación manual mediante Checkout Pro solo con PROMOS_PRO_SANDBOX=si, credenciales de prueba y URL aislada. El webhook consulta el pago en Mercado Pago, verifica la referencia firmada, moneda e importe y acredita una sola vez. Cancelar una solicitud pendiente invalida su acreditación local. No hay débitos recurrentes ni cancelación de una suscripción externa real. Falta probar el proveedor y resolver reintentos, firma del proveedor, pagos tardíos, reembolsos, conciliación y renovaciones automáticas. Revisar también el webhook comercial heredado, que procesa varios cambios fuera de una transacción.
- Las interfaces ios y android están reservadas y no ofrecen pagos ni redirección a contratación externa. Antes de distribución definir la clasificación del beneficio y el mecanismo permitido, verificar recibos y eventos de tienda, implementar restauración, vencimientos y cancelaciones, y revisar las políticas vigentes de Apple y Google. No se certificó cumplimiento.
- El administrador ingresa fuente oficial y condiciones, luego confirma la publicación. El proceso de revisión privada se ejecuta con `npm run revision`. La tarea horaria de GitHub Actions está inactiva salvo habilitación explícita mediante PROMOS_ACTIVAR_REVISION. Requiere secrets PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY. PROMOS_FEEDS es un mapa JSON de URL de fuente a URL HTTPS de feed autorizado por el operador. Se compara el hash del contenido. Una fuente nueva, un cambio o un error de consulta exige revisión. Sin feed se pide revisión a los siete días. Nunca se descarga automáticamente una URL ingresada en el panel. No se conectaron proveedores bancarios reales.
- El mismo proceso agrupa avisos en horario argentino con preferencias y frecuencia, y puede enviar un aviso genérico de Expo con EXPO_ACCESS_TOKEN y token de dispositivo. No se enviaron mensajes. Pendientes recibos de entrega, varios dispositivos por cuenta, push web, recordatorio de saldo de topes y tolerancia a caídas de la tarea.
- Falta validar escalabilidad de listados y estadísticas. Varias consultas están sujetas al máximo de filas de PostgREST y la búsqueda devuelve hasta 40 antes de algunos filtros. La distancia principal se calcula contra casa central. El mapa separa locales de la misma ciudad, pero la cobertura entre ciudades de una cadena requiere mejorar las consultas. El listado administrativo es básico y la auditoría registra intentos, sin distinguir aún el resultado de cada escritura. Falta reforzar el control de abuso de vistas, políticas de retención, permisos y revisión de dependencias transitivas.

## Verificación

```powershell
npm run check
npm test
npm run build
npm --prefix mobile run check
npm run test:web
```

- Los siete casos unitarios pasaron. Cubren los tres cálculos de precio, caja y reintegro, acumulabilidad, días de Argentina y validación.
- La suite arranca PostgreSQL desechable en 55281 y Astro local en 45183. Ejecuta la migración entera sobre tablas mínimas y sustitutos de las funciones espaciales. Las transacciones, permisos, concurrencia, topes, caducidad, 2×1, búsqueda, rechazo de cambios sin aprobación e idempotencia usan PostgreSQL real. El contrato HTTP sustituye Auth y PostgREST. Pasó el ciclo por PIN y bloqueo posterior del QR, incluyendo manipulación de cotización. No reemplaza la prueba con Supabase, PostGIS y Storage reales. Docker no estaba activo y no se ejecutaron asesores sobre la instancia alojada.
- La prueba Playwright requiere la demo Tandil con productos de muestra en TEST_URL, por defecto http://127.0.0.1:4321. En Windows usa Edge. Pasó a 390 y 1280 px en el servidor local de ensayo. Comprueba inicio, detalle, búsqueda, presentación de Pro sin cobros y redirección de ahorro protegido.
- Pasaron TypeScript web y móvil, compilación SSR, verificación de versiones Expo y exportación de JavaScript para ambas plataformas con `npx expo export --platform android --platform ios` desde mobile. No son binarios instalables. npm audit --omit=dev registró siete alertas moderadas por proyecto, sin altas ni críticas en esa ejecución. Se usaron overrides de tar y path-to-regexp en la web. Validar el empaquetado en staging.
- Antes de lanzar se necesitan pruebas de regresión autenticadas con base equivalente, dos comercios y sucursales, compra y reversión de sandbox, dispositivos físicos, geolocalización, push, accesibilidad y revisión de seguridad. Los datos bancarios, logo definitivo y acuerdos comerciales siguen pendientes.

