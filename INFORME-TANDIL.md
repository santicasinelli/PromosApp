# Promos · Tandil y canjes confirmados

**22 de diciembre de 2026 · rama local `codex/tandil-canjes`**

El commit `7f5fd9f` conserva el estado local que ya existía en PromosApp. Para revisar solo esta entrega, usar `git diff 7f5fd9f..HEAD`. No hubo push, despliegues, migraciones remotas, pagos ni publicaciones comerciales.

## Qué cambia

El alta, la programación y la publicación cuestan $0. Se conserva el calendario por bloques de 1, 3 y 7 días y el límite inicial de promociones simultáneas. La nueva programación usa una transacción, sin planes, adicionales ni órdenes. La creación de preferencias, los avisos de pago y la contratación de Pro quedan desactivados. Se retira el mes de prueba automático y se bloquean las antiguas campañas de membresía. Los registros contables históricos se conservan.

La única tarifa inicial es **ARS 300 por canje confirmado**, a cargo del comercio. Administración puede cambiarla. Un cambio invalida las cotizaciones anteriores y mantiene intactos los canjes ya registrados. Una comisión pendiente es una cuenta por cobrar. El panel registra manualmente un pago recibido con referencia y fecha. No se conectó un débito automático.

## Identidad y experiencia

Se analizaron los dos videos locales de `../Promos-Muse/Correccion/` antes de intervenir la interfaz.

- **Promos-Muse-20s-corregido.mp4** · La grilla blanca y los descuentos rojos de los segundos 4–6, el recorrido móvil de 10–14 y la escena de café de 16–18 guiaron el color, la escala de las tarjetas y la marca.
- **Promos-Final-corregido.mp4** · La extensión dura 31,5 s. Entre 10 y 23 s pasa de la búsqueda al corazón de favoritos y al cupón. Se trasladaron la jerarquía de títulos en negro y rojo, las transiciones breves y la respuesta visual al guardar. Se respetan las preferencias de movimiento reducido en web.

El lema es **Todas las ofertas en un mismo lugar**. La escena 3D de sierras, piedra, adoquines y vidrieras es una ilustración generada para Promos. Los pines del mapa muestran el mayor descuento calculable de cada grupo, con el símbolo % como alternativa. Para el 2×1 el porcentaje equivalente supone dos unidades de igual precio. Se mantienen Leaflet, cercanía, búsqueda, filtros, favoritos, cupones, ahorro declarado y confirmado y beneficios bancarios.

[Ingreso](docs/tandil/promo-390-inicio.png) · [Portada móvil](docs/tandil/promo-390-home.png) · [Mapa](docs/tandil/promo-390-mapa.png) · [Escritorio](docs/tandil/promo-1280-home.png)

## Cómo operar

| Lugar | Uso |
| --- | --- |
| `/gestion` → Comercios | Administración puede crear una ficha de Tandil sin usuario comercial, con domicilio y coordenadas. La ficha no tiene permisos de caja. Para vincularla, se verifica al responsable y se indica el ID de una cuenta existente sin otro comercio. |
| `/gestion` → Cargar oferta pública | Elegir comercio de Tandil, categoría, título, descuento porcentual, importe fijo o 2×1, fuente HTTPS, fechas inclusivas y condiciones. Foto opcional. La fuente es pública. Se verifica manualmente antes de publicar. |
| `/gestion` → Reportes de demanda y consumo | Orden por interesados. Contrastar vistas con guardados actuales e interés explícito único por cuenta y oferta. Tras acordar un 2×1 con el titular, crear una exclusiva vinculada a la oferta original y su sucursal. Las métricas no publican acuerdos automáticamente. |
| `/seller/dashboard` y `/checkout` | Crear y programar gratis. Las exclusivas que propone el comercio pasan por aprobación de la revisión vigente. Los cambios de condiciones requieren nueva revisión. |
| `/metricas` | Vistas, cuentas, guardados, interesados, rutas, compartidos, compras, descuentos, consumo neto, últimas 50 operaciones y sucursales. Asignar o revocar empleados por ID de cuenta y sucursal. El ID figura en Mi perfil. |
| `/oferta`, detalle y cupones | Consultar condiciones, fuente y vigencia. Marcar interés y guardar son acciones separadas. Solo las exclusivas habilitadas emiten QR. |
| `/caja` | Acceso desde cámara común o lector interno. Ingresar importe elegible y cantidad. Revisar la cotización, aplicar el descuento al ticket y confirmar expresamente. El titular opera casa central y sucursales adheridas propias. Los empleados operan únicamente sus sucursales asignadas y activas. |
| `/gestion` y `/metricas` | Saldos pendientes y cobrados, detalle por comprobante y referencia de liquidación. Solo administración actualiza la tarifa y registra el cobro. Auditoría en Gestión. |
| `/ahorro` y `/bancos` | Historial, registro manual y combinaciones bancarias sujetas a vigencia, compatibilidad y topes. El ahorro manual no genera comisiones. |

El enlace contiene un secreto aleatorio de 256 bits en el fragmento de la URL. El navegador lo retira de la barra y puede conservarlo transitoriamente durante el ingreso. El PIN de ocho dígitos sirve como alternativa. Ambos apuntan al mismo registro con vencimiento de **120 segundos** controlado por PostgreSQL. Se almacenan sus HMAC. Una nueva emisión reemplaza la anterior para la misma persona y promoción.

La API valida la identidad con Supabase y limita solicitudes. La cotización vincula cuenta de caja, código, compra, unidades, sucursal, descuento y tarifa. PostgreSQL vuelve a validar permisos, revisión, calendario, disponibilidad, mínimos y topes. La confirmación consume el código, registra movimiento, comisión y auditoría en una transacción. La apertura y el cálculo no generan deuda.

## Pruebas y límites

Se usó el proyecto existente con Astro SSR, React, Tailwind, Supabase y Expo. Para repetir en PowerShell, con las dependencias del proyecto y de mobile instaladas, ejecutar estos comandos desde PromosApp.

```powershell
npm run check
npm --prefix mobile run check
npm run build
$env:TEST_CAJA = '1'
npm test
```

Con `npm run demo` en otra terminal, ejecutar `npm run test:web` y `npm run test:diseno`. La demo en http://127.0.0.1:4321 usa ejemplos locales y no habilita cuentas o caja real.

- Pasaron TypeScript web y móvil, compilación SSR, ocho pruebas unitarias y exportación de los paquetes JavaScript de Expo para Android e iOS.
- PostgreSQL desechable probó alta editorial, vinculación, publicación gratuita, duplicados de interés, caducidad, reemisión, topes, revisión, 2×1, otra sucursal, revocación, autoconfirmación, tarifa modificada, competencia entre cajas, privilegios, saldos, auditoría y doble liquidación. El contrato HTTP comprobó autenticación, origen, cotización manipulada, bloqueo de pagos y reutilización.
- Edge con Playwright probó 320, 390, 768 y 1280 px. Los paneles de gestión y comercio se revisaron con datos simulados a 320 y 390 px. El ensayo de caja decodificó los píxeles de un QR de la web a 320 px, abrió el enlace en una segunda sesión de 390 px y verificó en la base cero cargos nuevos antes de confirmar y exactamente uno después.
- El esquema local sustituye funciones geográficas y usa tablas mínimas. Las pruebas sustituyen Auth y el transporte de PostgREST, así como las lecturas de detalle y sucursal en navegador. No acreditan la integración con un proyecto Supabase completo.

## Pendientes antes de lanzar

1. Probar en una copia aislada del esquema base con PostGIS. El repositorio no reconstruye por sí solo toda la base histórica. Aplicar en orden `20261218212737_plataforma_ahorro.sql` si aún falta y [20261222120000_canjes_tandil.sql](supabase/migrations/20261222120000_canjes_tandil.sql). Revisar especialmente las restricciones, políticas y permisos de comercio, dirección y publicación. La nueva migración admite propietario nulo solo para fichas editoriales, cambia la firma del canje y presupone una ciudad llamada Tandil. Conservar una copia previa para reversión.
2. Configurar URL pública HTTPS de ensayo en `PUBLIC_SITE_URL`, claves aisladas en servidor y la misma web en Expo. Dar el rol `admin` de `ah_rol` a una cuenta de ensayo verificada. El panel histórico de Instagram no concede ese permiso. Verificar con dos comercios, una cuenta revocada, OAuth, Storage, geolocalización y teléfonos físicos. La administración completa permanece en web. Las exportaciones de Expo no son binarios instalables.
3. Revisar fuentes, derechos de imágenes, datos de sucursales y acuerdos antes de cargar ofertas reales. No se importaron ofertas ni se contactó a comercios. El local acredita que aplicó el descuento. Sin integración con el sistema de ventas no se comprueba el ticket de manera independiente.
4. Definir conciliación, reversión de operaciones y tratamiento de contratos anteriores. Antes de escalar, verificar carga de reportes, paginación de catálogos, protección contra vistas artificiales y retención de eventos. Las visitas incluyen actividad anónima y no equivalen a compradores.
