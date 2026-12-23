> Documento histórico. Para la rama de Tandil, ver [informe actualizado](./INFORME-TANDIL.md). La pauta paga y Promos Pro quedaron desactivadas.

# Promos en la web

El diseño del archivo `diseño promo.zip` se integró en la aplicación Astro y React. La app de Expo en `mobile/` conserva su interfaz. El repositorio local ya incluía cambios de ahorro y canjes.

## Ver la demo en Windows

Abrí `Abrir PromosApp.cmd` en la carpeta superior del proyecto. También podés ejecutar `npm run demo` desde PromosApp y abrir [la portada local](http://127.0.0.1:4321/). Elegí **Explorar Tandil sin GPS**.

La demo usa las fotos de Figma y ejemplos de Tandil. Los favoritos de promociones y comercios duran lo que dura la pestaña. Las cuentas, el panel privado, las alertas reales, los cobros y los canjes requieren un entorno de desarrollo con Supabase. La configuración de ese entorno está documentada en ENTREGA.md.

## Qué cambia

- La navegación, la portada, el buscador, el mapa, los detalles, los perfiles y los estados vacíos usan los recursos del diseño. La tipografía Plus Jakarta Sans se sirve localmente.
- El porcentaje de portada se calcula con los precios de promociones y los descuentos porcentuales disponibles. Los filtros de categoría y ciudad siguen leyendo los catálogos de la aplicación.
- Mis cupones muestra las promociones guardadas según su vigencia y los canjes confirmados. Los códigos y la validación en caja siguen el proceso de Promos Pro. Los beneficios bancarios se muestran cuando hay datos asociados a la promoción o al comercio.
- El panel comercial conserva las funciones de edición, publicación, métricas y validación. El editor mantiene los ocho pasos del proyecto para conservar sus campos y usa el nuevo formato de portada.

## Pruebas locales

Ejecutá `npm run check`, `npm test` y `npm run build`. Con la demo encendida, `npm run test:web` y `npm run test:diseno` recorren la interfaz. En Windows usan Edge. Las capturas se guardan en la carpeta temporal del usuario.

