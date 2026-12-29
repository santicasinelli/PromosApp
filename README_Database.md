# PromosApp — Documentación de la Base de Datos

## 1. Descripción general

PromosApp utiliza PostgreSQL como base de datos y PostGIS para las operaciones geográficas.

La base está organizada en varios bloques:

```text
Ubicación
    país → provincia → ciudad → dirección

Usuarios
    usuario → comercio → dirección

Promociones
    comercio → promo → promo_imagen
                    └→ promo_publicacion

Comercialización
    plan (FREE/PRO)
    plan_publicacion (Relámpago/Fin de Semana/Semanal)
    suscripcion
    orden → orden_item → pago

Funciones especiales
    cupo_promocion_dia
    créditos
    favoritos
```

La separación más importante es:

- `plan`: nivel del vendedor (`FREE` o `PRO`).
- `plan_publicacion`: producto de publicación que puede comprar (`Promo Relámpago`, `Promo Fin de Semana`, `Promo Semanal`).
- `promo`: contenido de la promoción.
- `promo_publicacion`: una publicación concreta de una promo, con fechas, adicionales y precios.
- `suscripcion`: suscripción del vendedor a un plan.
- `orden` y `pago`: proceso comercial y de pago.

---

# 2. Extensiones

## PostGIS

Se utiliza para almacenar coordenadas y realizar consultas geográficas. Geocoding solo para la direccion y ubicacion del Comercio.

La columna:

```sql
geography(Point, 4326)
```

permite almacenar la ubicación como coordenada geográfica.

Se utiliza para:

- Ubicación actual del usuario.
- Ubicación de comercios.
- Cálculo de distancias.
- Búsquedas por radio.
- Consultas de proximidad.

---

# 3. Tablas

## 3.1 `spatial_ref_sys`

Tabla creada por PostGIS para almacenar los sistemas de referencia espacial.

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `srid` | `int4` | PK | Identificador del sistema de referencia |
| `auth_name` | `varchar` | Nullable | Autoridad del sistema |
| `auth_srid` | `int4` | Nullable | Identificador de la autoridad |
| `srtext` | `varchar` | Nullable | Representación textual |
| `proj4text` | `varchar` | Nullable | Definición PROJ |

Es una tabla administrada por PostGIS y normalmente no se modifica manualmente.

---

# 4. Ubicación geográfica

## 4.1 `pais`

Catálogo de países.

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `uuid` | PK | Identificador |
| `nombre` | `text` | UNIQUE | Nombre del país |

Relaciones:

```text
pais 1 ─── N provincia
```

---

## 4.2 `provincia`

Representa provincias/estados/regiones administrativas.

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `uuid` | PK | Identificador |
| `id_pais` | `uuid` | FK → `pais.id` | País al que pertenece |
| `nombre` | `text` | — | Nombre de la provincia |

Relaciones:

```text
pais 1 ─── N provincia
```

---

## 4.3 `ciudad`

Representa las ciudades disponibles.

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `uuid` | PK | Identificador |
| `id_provincia` | `uuid` | FK → `provincia.id`, única junto a `nombre` | Provincia |
| `nombre` | `text` | — | Nombre de la ciudad |

Relaciones:

```text
provincia 1 ─── N ciudad
```

Catálogo: 3.867 ciudades en las 24 provincias argentinas, cargadas desde
`supabase/seeds/ciudades_argentina.csv` (datos oficiales de la API Georef de
datos.gob.ar). En un entorno nuevo, después de aplicar las migraciones:

```bash
node scripts/seed-ciudades.mjs
```

El seed es idempotente: usa `on conflict do nothing`, así que se puede re-corrir
para refrescar el catálogo. El autocomplete (`/api/ciudades`) consulta el RPC
`listar_ciudades`, que normaliza acentos y rankea por coincidencia exacta,
después por prefijo y recién después el resto.

---

## 4.4 `direccion`

Representa una dirección física.

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `uuid` | PK | Identificador |
| `id_ciudad` | `uuid` | FK → `ciudad.id` | Ciudad |
| `localizacion` | `geography` | NOT NULL | Coordenadas geográficas |
| `codigo_postal` | `text` | Nullable | Código postal |
| `calle` | `text` | NOT NULL | Calle |
| `nro` | `text` | Nullable | Número |
| `created_at` | `timestamptz` | NOT NULL | Fecha de creación |

La ubicación se utiliza para consultas PostGIS.

Ejemplo:

```text
DIRECCION
    ├── ciudad
    ├── calle
    ├── número
    ├── código postal
    └── localización geográfica
```

---

# 5. Usuarios

## 5.1 `usuario`

Representa al usuario de OFFS.

Su `id` corresponde al `id` de `auth.users` de Supabase Auth.

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `uuid` | PK + FK → `auth.users.id` | Usuario autenticado |
| `nombre` | `text` | NOT NULL | Nombre |
| `apellido` | `text` | NOT NULL | Apellido |
| `dni` | `text` | UNIQUE, Nullable | DNI |
| `mail` | `text` | UNIQUE, NOT NULL | Email |
| `telefono` | `text` | Nullable | Teléfono |
| `tipo` | `usuario_tipo` | NOT NULL | Rol |
| `fecha_creacion` | `timestamptz` | NOT NULL | Fecha de alta |
| `current_location` | `geography` | Nullable | Ubicación actual |
| `current_city_id` | `uuid` | FK → `ciudad.id`, Nullable | Ciudad actual |

### Roles

```text
C = Cliente
V = Vendedor
A = Administrador
```

### Ubicación

`current_location` se utiliza para:

- buscar promociones cercanas;
- calcular distancias;
- filtrar promociones por proximidad.

`current_city_id` permite identificar rápidamente la ciudad actual del usuario.

Un usuario invitado puede utilizar la ubicación localmente sin necesidad de tener un registro persistente en `usuario`.

---

# 6. Comercios

## 6.1 `comercio`

Un vendedor puede tener múltiples comercios.

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `uuid` | PK | Identificador |
| `id_vendedor` | `uuid` | FK → `usuario.id` | Usuario propietario |
| `nombre` | `text` | NOT NULL | Nombre comercial |
| `descripcion` | `text` | Nullable | Descripción |
| `logo_path` | `text` | Nullable | Referencia al logo en Storage |
| `fecha_creacion` | `timestamptz` | NOT NULL | Fecha de creación |
| `online` | `bool` | NOT NULL | Indica si es exclusivamente online |
| `web` | `text` | Nullable | Web del comercio online |

## 6.1.1 `comercio_direccion`

Un comercio puede tener **varias direcciones** (sucursales). La relación vive en esta tabla puente; cada dirección pertenece a un solo comercio.

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id_comercio` | `uuid` | PK, FK → `comercio.id` ON DELETE CASCADE | Comercio |
| `id_direccion` | `uuid` | PK, UNIQUE, FK → `direccion.id` ON DELETE CASCADE | Dirección |
| `es_principal` | `bool` | NOT NULL | Dirección principal (se muestra primero) |
| `orden` | `int` | NOT NULL | Orden de visualización |
| `created_at` | `timestamptz` | NOT NULL | Fecha de creación |

### Regla de negocio

- Comercio físico (`online = false`): tiene una o más direcciones en `comercio_direccion`.
- Comercio online (`online = true`): no tiene direcciones; guarda su web en `comercio.web`.
- Las promos cuelgan de `comercio` (no de la dirección): son las mismas en todas las sucursales. En el mapa el comercio aparece una vez por cada dirección, con las mismas promos en cada pin.
- La ciudad de una promo se determina por **cualquiera** de las direcciones del comercio; la promo se muestra una sola vez en listados/Home aunque el comercio tenga varias direcciones en la misma ciudad.

Esto permite diferenciar:

```text
Comercio físico
    ├── dirección principal
    └── dirección secundaria (opcional)

Comercio online
    └── sin dirección física + web
```

Un vendedor puede tener:

```text
Vendedor A
├── Restaurante A
├── Heladería A
└── Tienda Online A
```

---

## 6.2 `comercio_contacto`

Guarda los canales de contacto de un comercio.

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `uuid` | PK | Identificador |
| `id_comercio` | `uuid` | FK → `comercio.id` | Comercio |
| `tipo` | `contacto_tipo` | NOT NULL | Tipo de contacto |
| `valor` | `text` | NOT NULL | URL, número o valor |

Tipos disponibles:

```text
WHATSAPP
INSTAGRAM
FACEBOOK
TIKTOK
YOUTUBE
TELEGRAM
WEBSITE
OTHER
```

---

## 6.3 `comercio_horario`

Representa los horarios semanales.

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `uuid` | PK | Identificador |
| `id_comercio` | `uuid` | FK → `comercio.id` | Comercio |
| `dia` | `int2` | 1–7 | Día de la semana |
| `apertura` | `time` | NOT NULL | Hora de apertura |
| `cierre` | `time` | NOT NULL | Hora de cierre |
| `apertura_2` | `time` | NULL | Hora de apertura del 2º turno (si se cierra y reabre) |
| `cierre_2` | `time` | NULL | Hora de cierre del 2º turno |

- `apertura_2` y `cierre_2` son ambas `NULL` o ambas NOT NULL (constraint).
- En cada turno la apertura es anterior al cierre: `apertura < cierre` y (si existe) `apertura_2 < cierre_2`.
- El 2º turno debe abrir después del cierre del 1º: `cierre < apertura_2`.

Valores de `dia`:

```text
1 = lunes
2 = martes
3 = miércoles
4 = jueves
5 = viernes
6 = sábado
7 = domingo
```

Se permiten varios registros para un mismo día.

Ejemplo:

```text
Lunes:
12:00 → 15:00
19:00 → 23:00
```

---

# 7. Catálogos de promociones

## 7.1 `categoria`

Catálogo administrado por PromosApp.

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `uuid` | PK | Identificador |
| `nombre` | `text` | UNIQUE | Nombre |

Ejemplos:

```text
Restaurantes
Heladerías
Ropa
Bares
Eventos
Servicios
```

El vendedor selecciona una categoría existente.

---

## 7.2 `oferta`

Catálogo de tipos de oferta administrado por PromosApp.

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `uuid` | PK | Identificador |
| `nombre` | `text` | UNIQUE | Nombre |

Ejemplos:

```text
2x1
3x2
10% OFF
20% OFF
30% OFF
50% OFF
```

La personalización se maneja en `promo.oferta_personalizada`.

La idea recomendada es conservar la oferta estándar y permitir un detalle adicional cuando corresponda.

---

# 8. Planes del vendedor

## 8.1 `plan`

Esta tabla representa **el nivel del vendedor**, no la duración de una promoción.

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `uuid` | PK | Identificador |
| `nombre` | `text` | UNIQUE | Nombre del plan |
| `descripcion` | `text` | Nullable | Descripción |
| `precio` | `numeric` | ≥ 0 | Precio |
| `moneda` | `bpchar` | — | Moneda |
| `activo` | `bool` | — | Disponible |
| `created_at` | `timestamptz` | — | Fecha |
| `tipo` | `plan_vendedor_tipo` | Nullable | FREE / PRO |
| `max_promos_gratis_por_dia` | `int4` | ≥ 0 | Límite diario |

### Tipos

```text
FREE
PRO
```

Ejemplo:

```text
FREE
precio = 0
max_promos_gratis_por_dia = 0

PRO
precio = 24900
max_promos_gratis_por_dia = 10
```

El plan pertenece al vendedor mediante `suscripcion`.

---

# 9. Promociones

## 9.1 `promo`

Representa el contenido de una promoción.

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `uuid` | PK | Identificador |
| `id_comercio` | `uuid` | FK → `comercio.id` | Comercio |
| `nombre` | `text` | NOT NULL | Nombre |
| `descripcion` | `text` | Nullable | Descripción |
| `precio` | `numeric` | Nullable | Precio del producto/oferta |
| `estado` | `promo_estado` | NOT NULL | Estado |
| `created_at` | `timestamptz` | NOT NULL | Creación |
| `updated_at` | `timestamptz` | NOT NULL | Actualización |
| `exclusiva` | `bool` | NOT NULL | Promo exclusiva |
| `codigo` | `text` | Nullable, UNIQUE parcial | Código exclusivo de 6 caracteres |
| `id_categoria` | `uuid` | FK → `categoria.id`, Nullable | Categoría |
| `id_oferta` | `uuid` | FK → `oferta.id`, Nullable | Oferta estándar |
| `oferta_personalizada` | `text` | Nullable | Texto personalizado |

### Estados

```text
DRAFT
PENDING
ACTIVE
FINISHED
CANCELLED
```

### `DRAFT`

La promo puede quedar incompleta.

Mientras está en `DRAFT`:

- no consume cupos;
- no requiere pago;
- no se publica.

Al publicar se deben validar los campos obligatorios.

---

## 9.2 Promoción exclusiva

Cuando:

```text
exclusiva = true
```

la promo utiliza un código alfanumérico de 6 caracteres.

El esquema previsto es:

```text
codigo = ABC123
```

Reglas:

```text
false → código NULL
true  → código obligatorio de 6 caracteres alfanuméricos
```

El código debe ser único.

---

## 9.3 `promo_imagen`

Guarda las imágenes asociadas a una promo.

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `uuid` | PK | Identificador |
| `id_promo` | `uuid` | FK → `promo.id` | Promo |
| `path` | `text` | NOT NULL | Ruta en Storage |
| `orden` | `int4` | ≥ 0 | Orden visual |
| `created_at` | `timestamptz` | NOT NULL | Fecha |

Las imágenes físicas no se almacenan en PostgreSQL.

Se almacenan en Supabase Storage y `path` mantiene la referencia.

---

# 10. Productos de publicación

## 10.1 `plan_publicacion`

Representa lo que el vendedor puede comprar para publicar una promo.

No es lo mismo que `plan`.

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `uuid` | PK | Identificador |
| `nombre` | `text` | UNIQUE | Nombre |
| `descripcion` | `text` | Nullable | Descripción |
| `duracion_dias` | `int4` | > 0 | Duración |
| `precio_por_dia` | `numeric` | ≥ 0 | Precio por día |
| `moneda` | `bpchar` | — | Moneda |
| `activo` | `bool` | — | Disponible |
| `created_at` | `timestamptz` | — | Fecha |

Productos iniciales:

```text
Promo Relámpago
1 día
$990 / día

Promo Fin de Semana
3 días
$830 / día

Promo Semanal
7 días
$670 / día
```

### Diferencia conceptual

```text
PLAN
FREE / PRO
    ↓
nivel del vendedor

PLAN_PUBLICACION
Relámpago / Fin de Semana / Semanal
    ↓
producto de publicación
```

---

# 11. Suscripciones

## 11.1 `suscripcion`

Representa la relación de un vendedor con un plan.

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `uuid` | PK | Identificador |
| `id_vendedor` | `uuid` | FK → `usuario.id` | Vendedor |
| `id_plan` | `uuid` | FK → `plan.id` | Plan |
| `estado` | `suscripcion_estado` | NOT NULL | Estado |
| `inicio` | `timestamptz` | Nullable | Inicio |
| `fin` | `timestamptz` | Nullable | Fin |
| `proveedor` | `text` | Nullable | Mercado Pago u otro |
| `proveedor_id` | `text` | Nullable | ID externo |
| `created_at` | `timestamptz` | NOT NULL | Creación |
| `updated_at` | `timestamptz` | NOT NULL | Actualización |

Estados:

```text
PENDING
ACTIVE
PAUSED
CANCELLED
EXPIRED
```

Un vendedor Pro debe tener una suscripción `ACTIVE` a un `plan` de tipo `PRO`.

---

# 12. Publicaciones de promociones

## 12.1 `promo_publicacion`

Es una de las tablas centrales del sistema.

Representa **una publicación concreta de una promoción durante un período específico**.

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `uuid` | PK | Identificador |
| `id_promo` | `uuid` | FK → `promo.id` | Promoción |
| `id_plan_publicacion` | `uuid` | FK → `plan_publicacion.id`, Nullable | Producto comprado |
| `id_suscripcion` | `uuid` | FK → `suscripcion.id`, Nullable | Suscripción Pro |
| `id_orden_item` | `uuid` | FK → `orden_item.id`, Nullable | Item de orden asociado |
| `id_orden_item` | `uuid` | FK → `orden_item.id`, Nullable | Item de orden asociado |
| `inicio` | `timestamptz` | NOT NULL | Inicio (00:00 hora argentina) |
| `fin` | `timestamptz` | NOT NULL | Fin (00:00 hora argentina del día siguiente) |
| `destacar` | `bool` | NOT NULL | Destacar en inicio |
| `publicar_instagram` | `bool` | NOT NULL | Historia de Instagram |
| `precio_base` | `numeric` | ≥ 0 | Precio de publicación |
| `precio_adicionales` | `numeric` | ≥ 0 | Precio de adicionales |
| `precio_total` | `numeric` | ≥ 0 | Total |
| `created_at` | `timestamptz` | NOT NULL | Creación |
| `estado` | `publicacion_estado` | NOT NULL | `CONFIRMED` / `ACTIVE` / `FINISHED` |
| `fechas` | `date[]` | NOT NULL | Días publicados |
| `destacar_fechas` | `date[]` | NOT NULL | Días destacados (subconjunto de `fechas`) |
| `instagram_fechas` | `date[]` | NOT NULL | Días de Instagram (subconjunto de `fechas`) |

### Regla de origen

Una publicación se financia de una sola forma:

```text
Compra individual:
id_plan_publicacion != NULL
id_suscripcion = NULL

o

Plan Pro:
id_plan_publicacion = NULL
id_suscripcion != NULL
```

Nunca ambas al mismo tiempo.

### Días de publicación

Los días son **días argentinos** (UTC-3, sin horario de verano): `fechas` guarda
los días elegidos en el calendario y `inicio` / `fin` la ventana que los cubre,
de las 00:00 ART del primer día a las 00:00 ART del día siguiente al último (los
arma `ventanaPublicacion`, en `src/lib/promos.ts`).

La base corre en UTC, así que no se compara contra `current_date` (a las 21:00
ART esa fecha ya cambió): las funciones usan `promosapp_hoy()`, el día argentino
(`supabase/migrations/20261015500000_home_dias_argentina.sql`). Con la ventana en
UTC, a partir de las 21:00 ART desaparecían de la Home y del mapa las promos de
ese día, incluidas las destacadas.

---

# 13. Cupos diarios

## 13.1 `cupo_promocion_dia`

Controla los espacios disponibles por día.

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `uuid` | PK | Identificador |
| `fecha` | `date` | UNIQUE | Día |
| `destacadas_totales` | `int4` | ≥ 0 | Máximo de destacadas |
| `destacadas_usadas` | `int4` | 0..total | Usadas |
| `instagram_totales` | `int4` | ≥ 0 | Máximo Instagram |
| `instagram_usadas` | `int4` | 0..total | Usadas |
| `created_at` | `timestamptz` | NOT NULL | Creación |

Valores por defecto:

```text
10 destacadas por día
10 publicaciones de Instagram por día
```

### Alcance

Estos límites son globales para PromosApp.

Ejemplo:

```text
20/09/2026

Inicio:
10 / 10

Instagram:
7 / 10
```

La siguiente promo que intente destacar queda bloqueada, mientras que Instagram todavía tiene 3 espacios.

---

# 14. Créditos

## 14.1 `credito`

Representa créditos o beneficios de publicaciones asignados a un vendedor.

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `uuid` | PK | Identificador |
| `id_vendedor` | `uuid` | FK → `usuario.id` | Vendedor |
| `cantidad_total` | `int4` | > 0 | Créditos otorgados |
| `cantidad_usada` | `int4` | ≥ 0 | Créditos consumidos |
| `fecha_creacion` | `timestamptz` | NOT NULL | Creación |
| `fecha_vencimiento` | `timestamptz` | Nullable | Vencimiento |

No se debe permitir:

```text
cantidad_usada < 0
```

ni:

```text
cantidad_usada > cantidad_total
```

Los créditos deben consumirse mediante operaciones controladas, no mediante modificaciones directas del cliente.

---

# 15. Órdenes

## 15.1 `orden`

Representa una operación comercial.

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `uuid` | PK | Identificador |
| `id_vendedor` | `uuid` | FK → `usuario.id` | Vendedor |
| `subtotal` | `numeric` | ≥ 0 | Subtotal |
| `descuento` | `numeric` | ≥ 0 | Descuento |
| `total` | `numeric` | ≥ 0 | Total |
| `moneda` | `bpchar` | — | Moneda |
| `estado` | `orden_estado` | NOT NULL | Estado |
| `fecha_creacion` | `timestamptz` | NOT NULL | Creación |
| `fecha_vencimiento` | `timestamptz` | Nullable | Expiración |

Estados:

```text
PENDING
PAID
CANCELLED
EXPIRED
```

El precio de la orden debe quedar congelado en la propia orden.

El precio de publicación sale de `plan_publicacion.precio_por_dia` multiplicado
por la cantidad de días publicados:

```text
Plan Semanal
precio_por_dia = $670

7 días publicados:
subtotal = 7 × $670 = $4690
```

Aunque posteriormente el plan cambie de precio, la orden existente mantiene su valor.

---

# 16. Detalle de órdenes

## 16.1 `orden_item`

Representa cada elemento comprado dentro de una orden.

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `uuid` | PK | Identificador |
| `id_orden` | `uuid` | FK → `orden.id` | Orden |
| `id_plan` | `uuid` | Nullable | Referencia a plan |
| `id_promo` | `uuid` | Nullable | Promo asociada |
| `cantidad` | `int4` | > 0 | Cantidad |
| `precio_unitario` | `numeric` | ≥ 0 | Precio unitario |
| `subtotal` | `numeric` | ≥ 0 | Subtotal |
| `descripcion` | `text` | Nullable | Descripción |

Puede utilizarse para registrar:

```text
Promo Relámpago
Destacar
Instagram
Gold
```

como conceptos comerciales.

---

# 17. Pagos

## 17.1 `pago`

Representa el pago procesado por un proveedor.

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `uuid` | PK | Identificador |
| `id_orden` | `uuid` | FK → `orden.id` | Orden |
| `proveedor` | `text` | NOT NULL | Proveedor |
| `proveedor_id` | `text` | Nullable | ID externo del pago |
| `proveedor_orden_id` | `text` | Nullable | ID de la orden del proveedor (Mercado Pago: `payment.order.id`) |
| `valor` | `numeric` | ≥ 0 | Valor |
| `moneda` | `bpchar` | — | Moneda |
| `estado` | `pago_estado` | NOT NULL | Estado |
| `metodo_pago` | `text` | Nullable | Medio utilizado |
| `pagado_en` | `timestamptz` | Nullable | Fecha |
| `created_at` | `timestamptz` | NOT NULL | Creación |
| `updated_at` | `timestamptz` | NOT NULL | Actualización |

Proveedor inicial:

```text
MERCADO_PAGO
```

Estados:

```text
PENDING
APPROVED
REJECTED
CANCELLED
REFUNDED
```

La aprobación real del pago debe venir del backend/webhook de Mercado Pago, no del frontend.

---

# 17.1 Adicionales

## `adicional`

Los adicionales son funcionalidades opcionales de una publicación.

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `uuid` | PK | Identificador |
| `nombre` | `text` | UNIQUE | Nombre |
| `descripcion` | `text` | Nullable | Descripción |
| `precio_por_dia` | `numeric` | ≥ 0 | Precio diario |
| `moneda` | `char(3)` | — | Moneda |
| `activo` | `bool` | — | Disponible |
| `created_at` | `timestamptz` | — | Fecha |

Valores iniciales:

```text
Destacar  → $990/día
Instagram → $990/día
Gold      → $1485/día
```

Gold representa simultáneamente:

```text
destacar = true
publicar_instagram = true
```

pero utiliza el precio promocional de Gold.

---

# 18. Reglas y funciones adicionales incorporadas

## `crear_cupo_dia`

Crea la fila diaria de cupos con los valores por defecto:

```text
10 destacadas
10 historias de Instagram
```

solo cuando todavía no existe la fecha.

## `obtener_limite_pro`

Devuelve el máximo de publicaciones gratuitas por día configurado para el Plan Pro del vendedor.

## `publicacion_estado`

Permite diferenciar borradores, reservas y publicaciones efectivamente confirmadas:

```text
DRAFT
RESERVED
PENDING_PAYMENT
CONFIRMED
ACTIVE
FINISHED
CANCELLED
EXPIRED
```

## Reserva de cupos

`reservar_cupos_publicacion` y `liberar_cupos_publicacion` controlan de forma transaccional los cupos de Inicio e Instagram.

La reserva utiliza `FOR UPDATE` para evitar que dos operaciones concurrentes ocupen el mismo último cupo.

---

# 19. Reglas críticas pendientes de aplicación operacional

Estas reglas deben cumplirse mediante RPC/backend y no mediante modificaciones directas desde el frontend:

1. Una publicación debe pertenecer al mismo vendedor que su `suscripcion` Pro.
2. Una publicación gratuita Pro solo puede crearse si todos los días del período tienen espacio dentro del límite del comercio.
3. Si no hay espacio Pro en algún día, la publicación puede pasar a modalidad pagada.
4. El producto `plan_publicacion` determina la duración de la publicación.
5. El precio queda congelado en `promo_publicacion` y `orden_item`.
6. La confirmación de pago debe depender del webhook/verificación del proveedor de pagos.
7. Las reservas de Inicio e Instagram deben liberarse cuando una operación pendiente expira o es cancelada.
8. Los cambios de estado críticos deben validarse en backend/RPC.

---

# 20. Cupos de PromosApp

Los dos inventarios son independientes:

```text
INICIO
máximo 10 destacadas por día

INSTAGRAM
máximo 10 historias por día
```

Una publicación puede consumir uno o ambos.

Ejemplo Gold durante 3 días:

```text
3 cupos de Inicio
+
3 cupos de Instagram
```

La disponibilidad del frontend es informativa; la reserva definitiva se realiza en una operación transaccional.

---

# 21. Plan Pro y publicaciones pagadas

El beneficio Pro no impide las publicaciones pagadas.

Ejemplo para un comercio:

```text
10 publicaciones Pro gratuitas
+
15 publicaciones pagadas
```

Las 15 pagadas no consumen el cupo gratuito Pro.

Si una publicación de varios días no puede ser completamente cubierta por Pro, se puede realizar como publicación pagada utilizando el `plan_publicacion` correspondiente.

---

# 22. Código de promoción exclusiva

Una promoción exclusiva debe tener un código de exactamente seis caracteres alfanuméricos.

Ejemplo:

```text
A7K92B
```

Reglas:

```text
exclusiva = false → codigo = NULL
exclusiva = true  → codigo obligatorio
```

El código es único dentro de PromosApp.

---

# 23. Diferencia entre Plan y Plan de Publicación

```text
PLAN
FREE / PRO
    ↓
Nivel del vendedor

PLAN_PUBLICACION
Relámpago / Fin de Semana / Semanal
    ↓
Producto utilizado para publicar
```

No deben mezclarse.

`promo` no debe almacenar el plan FREE/PRO del vendedor.

---

# 24. Arquitectura de seguridad

```text
Supabase Auth
      ↓
Identidad
      ↓
RLS
      ↓
Permisos
      ↓
RPC / Backend
      ↓
Reglas transaccionales
      ↓
PostgreSQL / PostGIS
```

El frontend nunca debe ser la autoridad sobre:

```text
precios
pagos
cupos
créditos
suscripciones
roles
```

---

# 18. Favoritos

## 18.1 `favorito`

Permite guardar promociones como favoritas.

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id_usuario` | `uuid` | PK compuesta + FK | Usuario |
| `id_promo` | `uuid` | PK compuesta + FK | Promoción |
| `created_at` | `timestamptz` | NOT NULL | Fecha |

Clave primaria:

```text
(id_usuario, id_promo)
```

Esto impide guardar dos veces la misma promoción para el mismo usuario.

Relación:

```text
usuario 1 ─── N favorito N ─── 1 promo
```

Solo los usuarios autenticados pueden crear, consultar y eliminar sus propios favoritos.

Los invitados no tienen acceso a esta tabla.

---

# 25. Tipos ENUM

## `usuario_tipo`

```text
C
V
A
```

| Valor | Significado |
|---|---|
| `C` | Cliente |
| `V` | Vendedor |
| `A` | Administrador |

---

## `contacto_tipo`

```text
WHATSAPP
INSTAGRAM
FACEBOOK
TIKTOK
YOUTUBE
TELEGRAM
WEBSITE
OTHER
```

---

## `plan_vendedor_tipo`

```text
FREE
PRO
```

---

## `promo_estado`

```text
DRAFT
PENDING
ACTIVE
FINISHED
CANCELLED
```

---

## `promo_tipo`

```text
BASIC
FEATURED
```

Este enum puede mantenerse por compatibilidad si existen objetos de base que todavía lo utilizan, pero el modelo comercial actual distingue mejor entre:

```text
plan del vendedor
+
plan de publicación
+
adicionales
```

---

## `orden_estado`

```text
PENDING
PAID
CANCELLED
EXPIRED
```

---

## `pago_estado`

```text
PENDING
APPROVED
REJECTED
CANCELLED
REFUNDED
```

---

## `suscripcion_estado`

```text
PENDING
ACTIVE
PAUSED
CANCELLED
EXPIRED
```

---

# 26. Relaciones principales

## Ubicación

```text
PAIS
  │
  └── PROVINCIA
         │
         └── CIUDAD
                │
                └── DIRECCION
```

---

## Usuarios y comercios

```text
USUARIO
   │
   └──< COMERCIO
             │
             ├── DIRECCION
             ├── CONTACTOS
             └── HORARIOS
```

Un vendedor puede tener varios comercios.

---

## Promociones

```text
COMERCIO
   │
   └──< PROMO
          │
          ├──< PROMO_IMAGEN
          │
          └──< PROMO_PUBLICACION
                         │
                         ├── PLAN_PUBLICACION
                         │
                         └── SUSCRIPCION
```

---

## Planes

```text
USUARIO/VENDEDOR
       │
       └──< SUSCRIPCION >── PLAN
```

y:

```text
PLAN_PUBLICACION
       │
       └──< PROMO_PUBLICACION
```

---

## Órdenes y pagos

```text
ORDEN
  │
  ├──< ORDEN_ITEM
  │
  └──< PAGO
```

---

## Favoritos

```text
USUARIO
   │
   └──< FAVORITO >── PROMO
```

---

# 27. Lógica comercial

## 21.1 Promos sueltas

El vendedor FREE o PRO puede comprar:

```text
Promo Relámpago
1 día
$990

Promo Fin de Semana
3 días
$2228

Promo Semanal
7 días
$5198
```

---

## 21.2 Adicionales

Los adicionales se aplican a `promo_publicacion`.

```text
Destacar
+$990/día

Instagram
+$990/día

Gold
+$1485/día
```

Gold representa:

```text
Destacar = true
publicar_instagram = true
```

pero utiliza el precio especial de Gold.

---

## 21.3 Plan Pro

El vendedor Pro paga:

```text
$24.900 / mes
```

y obtiene publicaciones básicas gratuitas.

Límite:

```text
máximo 10 promociones gratuitas activas
por comercio y por día
```

Las publicaciones que superen el límite deben pagarse normalmente.

Las promociones pagadas no consumen ni reducen el cupo gratuito.

---

# 28. Triggers

## `trg_pago_updated_at`

Actualiza automáticamente:

```text
pago.updated_at
```

cuando se modifica un pago.

---

## `trg_promo_updated_at`

Actualiza automáticamente:

```text
promo.updated_at
```

cuando se modifica una promoción.

---

# 29. Funciones

## `adquirir_lock_comercio`

Obtiene un bloqueo transaccional sobre un comercio.

Objetivo:

Evitar condiciones de carrera al comprobar el límite de publicaciones gratuitas del Plan Pro.

Conceptualmente:

```text
Request A
   ↓
lock comercio

Request B
   ↓
espera

Request A
   ↓
comprueba límite
   ↓
crea publicación
   ↓
commit

Request B
   ↓
continúa
   ↓
comprueba nuevamente
```

---

## `vendedor_tiene_pro`

### Parámetros

```text
p_id_vendedor
p_momento
```

### Devuelve

```text
boolean
```

Determina si el vendedor tiene una suscripción Pro activa en un momento determinado.

Evalúa:

- vendedor;
- plan;
- tipo `PRO`;
- suscripción `ACTIVE`;
- fecha de inicio;
- fecha de finalización.

---

## `contar_promos_pro_dia`

### Parámetros

```text
p_id_comercio
p_fecha
```

### Devuelve

```text
integer
```

Cuenta las publicaciones cubiertas por una suscripción Pro que se superponen con un día determinado.

No cuenta publicaciones pagadas.

---

## `puede_publicar_gratis_pro`

### Parámetros

```text
p_id_vendedor
p_id_comercio
p_inicio
p_fin
```

### Devuelve

```text
boolean
```

Determina si una publicación puede ser cubierta gratuitamente por Pro.

Comprueba **cada día del período**.

Ejemplo:

```text
Promo Semanal
20/09 → 27/09
```

se analiza como:

```text
20/09
21/09
22/09
23/09
24/09
25/09
26/09
```

Si cualquier día alcanza el límite de 10, la publicación completa deja de estar cubierta gratuitamente.

---

## `evaluar_publicacion_pro`

Devuelve información para decidir si una publicación puede ser gratuita.

Información conceptual:

```text
tiene_pro
puede_ser_gratis
limite_diario
mensaje
```

Ejemplo:

```text
tiene_pro = true
puede_ser_gratis = true
limite_diario = 10
```

o:

```text
tiene_pro = true
puede_ser_gratis = false
limite_diario = 10
mensaje = límite alcanzado
```

---

## `consultar_cupos_publicacion`

### Parámetros

```text
p_inicio
p_fin
```

### Devuelve

Para cada día:

```text
fecha
destacadas_disponibles
instagram_disponibles
```

Se utiliza para que la interfaz pueda mostrar:

```text
Destacar en Inicio
Disponible

Instagram
No disponible
```

Esta función consulta disponibilidad pero no reserva.

---

## `puede_reservar_cupos`

### Parámetros

```text
p_inicio
p_fin
p_destacar
p_instagram
```

### Devuelve

```text
boolean
```

Comprueba si todas las opciones solicitadas tienen disponibilidad durante todo el período.

Por ejemplo:

```text
Destacar = true
Instagram = true
```

requiere:

```text
cupo de inicio disponible
+
cupo de Instagram disponible
```

para cada día.

---

## `reservar_cupos_publicacion`

### Parámetros

```text
p_id_publicacion
```

### Devuelve

```text
boolean
```

Reserva definitivamente los cupos necesarios.

Utiliza:

```sql
FOR UPDATE
```

para evitar carreras concurrentes.

Para una publicación Gold de 3 días:

```text
3 cupos de destacadas
+
3 cupos de Instagram
```

---

## `liberar_cupos_publicacion`

### Parámetros

```text
p_id_publicacion
```

Libera los cupos previamente reservados.

Se utiliza cuando corresponde cancelar o revertir una reserva.

Ejemplos:

- pago rechazado;
- orden cancelada;
- reserva expirada;
- publicación cancelada.

---

## `reservar_cupo_destacada`

Función heredada/reemplazada conceptualmente por:

```text
reservar_cupos_publicacion
```

Su objetivo original era reservar un cupo de destacada individual.

La lógica actual debería centralizarse en `reservar_cupos_publicacion`, ya que ahora existen dos inventarios:

```text
Inicio
Instagram
```

---

## `liberar_cupo_destacada`

Función heredada/reemplazada conceptualmente por:

```text
liberar_cupos_publicacion
```

La nueva función permite liberar simultáneamente los cupos de:

```text
Inicio
Instagram
```

---

# 30. Reglas críticas de seguridad

## Autenticación

Supabase Auth controla la identidad.

La tabla:

```text
usuario.id
```

corresponde a:

```text
auth.users.id
```

---

## RLS

Las tablas expuestas a clientes deben utilizar Row Level Security.

### Cliente

Puede:

```text
ver promociones publicadas
ver comercios
ver categorías
ver ofertas
gestionar sus favoritos
gestionar su propio perfil
```

No puede:

```text
aprobar pagos
modificar cupos
crear créditos
modificar precios
modificar promociones ajenas
```

---

### Vendedor

Puede administrar únicamente sus propios:

```text
comercios
promociones
imágenes
contactos
horarios
órdenes
```

No puede:

```text
modificar el estado de un pago
modificar cupos
modificar su plan directamente
modificar créditos directamente
modificar comercios ajenos
```

---

### Administrador

Puede administrar catálogos y operaciones administrativas mediante policies y funciones controladas.

---

# 31. Reglas para las promociones

## Borrador

Una promo `DRAFT`:

```text
puede estar incompleta
no está publicada
no genera pago
no consume cupos
```

## Publicación

Antes de crear una publicación efectiva deben validarse:

```text
comercio válido
promo válida
categoría
oferta
imágenes requeridas
fecha/hora
sucursales/dirección según modelo
plan o suscripción
cupos
```

---

# 32. Regla para destacados

Existe un límite global:

```text
máximo 10 promociones destacadas por día
```

La 11.ª no puede reservarse.

Una publicación de varios días consume un cupo por cada día.

---

# 33. Regla para Instagram

Existe un límite global:

```text
máximo 10 publicaciones de Instagram por día
```

La 11.ª queda bloqueada.

Gold consume ambos cupos.

---

# 34. Regla para Plan Pro

El límite de Pro es independiente de los cupos globales.

Ejemplo:

```text
Plan Pro del vendedor
10 publicaciones gratuitas por comercio/día
```

Puede existir simultáneamente:

```text
10 publicaciones Pro gratuitas
+
15 publicaciones pagadas
```

No hay conflicto.

Las pagadas no cuentan dentro del límite gratuito Pro.

---

# 35. Flujo de una publicación

```text
Vendedor
   ↓
Crear promo
   ↓
DRAFT
   ↓
Seleccionar duración
   ↓
Seleccionar fechas
   ↓
Seleccionar adicionales
   ↓
Determinar si tiene Pro
   ↓
Comprobar límite Pro
   ↓
Comprobar cupos
   ↓
Calcular precio
   ↓
Crear ORDEN
   ↓
Mercado Pago
   ↓
Webhook
   ↓
Pago aprobado
   ↓
Reservar/confirmar cupos
   ↓
PUBLICAR
```

---

# 36. Ejemplo completo

Un vendedor Pro crea:

```text
Promo:
2x1 Hamburguesas

Duración:
3 días

20/09 → 23/09
```

Y selecciona:

```text
Destacar = Sí
Instagram = Sí
```

Entonces:

```text
Publicación:
20/09
21/09
22/09
```

Se necesitan:

```text
3 cupos de Inicio
3 cupos de Instagram
```

Si el Plan Pro tiene espacio gratuito:

```text
precio base = $0
```

Los adicionales se cobran:

```text
Gold
$1485 × 3
= $4455
```

La orden sería:

```text
subtotal = $4455
descuento = $0
total = $4455
```

---

# 37. Consideraciones de arquitectura

La base de datos debe ser la responsable de mantener las reglas críticas.

El frontend puede mostrar opciones y disponibilidad, pero no debe ser la autoridad.

Ejemplo:

```text
Frontend:
"Destacar está disponible"

        ↓

Backend/DB:
verificar nuevamente

        ↓

Reserva atómica
```

Esto evita problemas de concurrencia y manipulación del cliente.

---

# 38. Resumen de entidades

```text
UBICACIÓN
├── pais
├── provincia
├── ciudad
└── direccion

USUARIOS
└── usuario

COMERCIOS
├── comercio
├── comercio_contacto
└── comercio_horario

PROMOCIONES
├── promo
├── promo_imagen
└── promo_publicacion

CATÁLOGOS
├── categoria
└── oferta

PLANES
├── plan
├── suscripcion
└── plan_publicacion

COMERCIAL
├── orden
├── orden_item
└── pago

BENEFICIOS
├── credito
└── favorito

CUPOS
└── cupo_promocion_dia
```

---

# 39. Modelo conceptual final

```text
                         ┌─────────────┐
                         │  USUARIO    │
                         └──────┬──────┘
                                │
                    ┌───────────┴───────────┐
                    │                       │
                    ▼                       ▼
               SUSCRIPCION             COMERCIO
                    │                       │
                    ▼                       ├── CONTACTO
                  PLAN                     ├── HORARIO
                                           │
                                           ▼
                                         PROMO
                                           │
                          ┌────────────────┼────────────────┐
                          │                │                │
                          ▼                ▼                ▼
                    PROMO_IMAGEN    PROMO_PUBLICACION   FAVORITO
                                           │
                              ┌────────────┼────────────┐
                              │            │            │
                              ▼            ▼            ▼
                        PLAN_PUBLIC.   SUSCRIPCION   CUPOS
                              │
                              ▼
                            ORDEN
                              │
                         ┌────┴────┐
                         ▼         ▼
                    ORDEN_ITEM   PAGO
```

---

# 40. Decisiones clave

1. `plan` representa **FREE/PRO del vendedor**.
2. `plan_publicacion` representa **Relámpago/Fin de Semana/Semanal**.
3. `promo` representa el contenido de la promoción.
4. `promo_publicacion` representa cuándo y cómo se publica.
5. `suscripcion` relaciona al vendedor con FREE/PRO.
6. `cupo_promocion_dia` controla los máximos globales de Inicio e Instagram.
7. PostGIS maneja las ubicaciones y distancias. Geocoding solo para la direccion y ubicacion del Comercio.
8. Supabase Auth maneja la autenticación.
9. RLS controla el acceso a los datos.
10. Mercado Pago procesa los pagos; PromosApp registra y valida su estado.
