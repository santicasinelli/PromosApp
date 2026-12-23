# Promos · Descubrir

**Rama local `codex/descubrir`** sobre `f4c34a1`, la entrega de [Tandil y canjes](INFORME-TANDIL.md). Para revisar los cambios, usar `git diff f4c34a1..HEAD`. Todo se probó en local. No se publicaron ofertas, no se ejecutaron migraciones remotas y no se realizaron cobros.

[Oferta pública](docs/descubrir/dfpublic.png) · [Exclusiva](docs/descubrir/df390.png) · [Pantalla compacta](docs/descubrir/df320.png) · [Escritorio](docs/descubrir/df1280.png)

## Recorrido

El botón rojo del personaje abre Descubrir. El orden móvil es Inicio, Cupones, Promos, Favoritos y Perfil. En Expo se llega al mapa y a los bancos desde Inicio. En escritorio se puede usar rueda, trackpad, flechas y Re Pág o Av Pág. El mapa de Tandil y la información del comercio aprovechan los laterales.

Se revisaron los originales locales de `../Promos-Muse/Correccion/` antes de diseñar. Las tarjetas, los precios y el contraste del tramo 9–15 s de `Promos-Muse-20s-corregido.mp4` guiaron la jerarquía comercial. El corazón, el cupón y el guiño final de `Promos-Final-corregido.mp4` guiaron las transiciones y el uso del personaje. Se reutilizaron la cara oficial y la ilustración de las sierras, el adoquinado, los comercios y el pin 3D.

- **Para vos** ordena cada lote por preferencias, afinidad por categoría, tiempo de lectura, Me gusta, guardados, compartidos, canjes, cercanía, hora argentina, vigencia y beneficios bancarios compatibles con el perfil. Se priorizan comercios nuevos y se alternan productos y tiendas cuando hay variedad. Las vistas recientes pierden prioridad.
- **Cerca tuyo** ordena por distancia hasta 5 km. La ubicación es opcional y las coordenadas del feed se redondean a tres decimales antes del envío en el cuerpo de la consulta. No se guardan en los eventos. **Terminan hoy** usa el fin real de la campaña o publicación en horario argentino.
- Hay paginación por cursor de fecha o distancia e identificador, con diez resultados por lote. Al agotarse el catálogo se vuelven a consultar las ofertas vigentes. Si queda una sola, no se repite seguidamente. Se recorta el historial en memoria por bloques de veinte. Volver recupera la oferta por identificador y modo, mediante la sesión de la pestaña web o SecureStore en Expo. Un enlace directo tiene prioridad.
- La web usa desplazamiento con ajuste automático, precarga fotos cercanas y mantiene hasta cinco publicaciones montadas. Expo usa FlatList. Solo se monta el video activo, con inicio silenciado. Se respeta movimiento reducido y, en navegadores compatibles, ahorro de datos. Los videos se cargan mediante URL HTTPS desde el editor web. No se añadió alojamiento ni transcodificación. Se reutilizan las fotos de los productos disponibles para los carruseles.
- Doble toque da Me gusta. El marcador guarda en Favoritos. Ambas acciones requieren cuenta fuera de la demo. El menú comparte por WhatsApp, enlace directo o selector del sistema. El enlace HTTPS abre la publicación web. Expo también reconoce `promos://descubrir?id=UUID`.
- Una pública recopilada identifica a Promos y muestra su fuente. Administración puede incluir video y precio habitual con foto. En un 2×1 el precio habitual corresponde a dos unidades de igual valor. El cálculo definitivo se hace sobre la compra elegible en caja.

## Canjes y medición

Solo una campaña canjeable permite **APLICAR CUPÓN**. Primero se consultan condiciones. Generar un QR único de dos minutos registra la emisión y conserva la validación existente. El servidor atribuye la emisión a Descubrir mediante la referencia interna del canje. Abrir, guardar, compartir, generar, escanear y cotizar cuestan $0. La confirmación de la caja autorizada después de aplicar el descuento registra ahorro y comisión en la misma transacción. Se conserva la tarifa inicial configurable de ARS 300 y el bloqueo de reutilización. Pro sigue desactivada.

El comercio ve totales y desglose por oferta en Métricas. Se cuenta una vista al acumular 800 ms visibles. El tiempo excluye el segundo plano y las hojas de detalle, con tope de cinco minutos por visita. Un cierre abrupto puede acortar el último tiempo registrado. Las cuentas únicas excluyen visitantes anónimos. Me gusta y guardados son estados actuales. Compartir mide la acción de copiar, abrir WhatsApp o usar el selector, sin comprobar recepción. Cómo llegar y visitas al comercio miden aperturas. La conversión se calcula como canjes confirmados atribuidos divididos por vistas. Los montos corresponden a las comisiones registradas en esos canjes.

## Verificación local

| Prueba | Resultado |
| --- | --- |
| `npm run check`, `npm --prefix mobile run check`, `npm run build` | TypeScript y compilación SSR correctos |
| `$env:TEST_CAJA='1'` y `npm test` en PowerShell | Nueve pruebas unitarias, PostgreSQL temporal, API Astro y Edge. Se verificaron recomendaciones, permisos, vencimiento, concurrencia, señales, duplicados, persistencia de Me gusta al recargar y atribución al comercio. Se leyó el QR de una pantalla de 320 px y se confirmó en otra de 390 px. Cero comisiones antes de confirmar, una después. |
| Con `npm run demo` activo, `npm run test:descubrir` | Edge a 320, 390, 768 y 1280 px. Gesto vertical, doble toque, rueda, teclado, carrusel, enlaces, guardar, volver, GPS simulado y denegado, error con reintento, catálogo vacío y reproducción del video local de campaña. Esta última prueba se ejecuta cuando está el MP4 original. |
| Rendimiento de la demo | En la pasada local, 241–1356 ms desde pulsar el acceso hasta la primera publicación visible. Tras 63 avances permanecían cinco publicaciones montadas. Son mediciones de desarrollo en esta máquina. |
| `npm run test:web` y `npm run test:diseno` | Recorridos previos y verificaciones de ancho correctos |
| Desde mobile, `node node_modules/expo/bin/cli export --platform ios --platform android` | Paquetes JavaScript de ambas plataformas, unos 3,3 MB cada uno |

La [demo local](http://127.0.0.1:4321/descubrir) usa únicamente ejemplos de desarrollo y no emite QR válidos. La prueba de caja usa una base desechable separada, con las funciones SQL de la aplicación, Auth y transporte REST sustituidos, y datos controlados de detalle y sucursales. Las funciones geográficas se simulan en el esquema mínimo.

## Pendientes antes de publicar

1. En una copia aislada del esquema histórico con PostGIS, aplicar después de las dos migraciones de ahorro y canjes la [migración de Descubrir](supabase/migrations/20261222235000_descubrir.sql). Comprobar roles, políticas de favoritos, distancias, índices y latencia con volúmenes representativos. El endpoint usa la identidad validada por el middleware y la clave de servicio solo en el servidor.
2. Probar con cuentas y material de ensayo en Supabase, dos sucursales y teléfonos físicos iOS y Android. Revisar permisos revocados, áreas seguras, accesibilidad con lectores de pantalla, batería, reproducción en red móvil y apertura desde cámaras y apps externas. La exportación Expo no instala binarios en dispositivos.
3. Configurar enlaces universales y App Links si se quiere que los enlaces HTTPS salten automáticamente a la app instalada. Verificar derechos y vigencia de las ofertas y videos. Revisar retención y controles de volumen de señales anónimas antes de una campaña masiva. La atribución mide la confirmación del comercio. La verificación independiente del ticket requeriría integrar el sistema de ventas.
