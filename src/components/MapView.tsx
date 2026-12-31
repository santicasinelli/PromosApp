import { useEffect, useMemo, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import './MapView.css';
import { catalog, classifyProduct, groupForName, photoPosition } from '../lib/productCatalog';
import { extraLocationsLabel } from '../lib/commerceAddresses';
import type { PromoCardData } from '../lib/promos';

interface Pin {
  id: string;
  title: string;
  seller_id: string;
  business_name: string;
  lat: number;
  lon: number;
  /** Categoría de esta promo (cada promo tiene la suya). */
  categoria?: string | null;
  /** Logo del comercio, resuelto por `/api/map-pins` para el pin del mapa. */
  logo_url?: string | null;
  /** Dirección concreta de este pin (un comercio puede tener varias). */
  direccion_id?: string | null;
  direccion?: string | null;
  promo?: PromoCardData | null;
}

/**
 * Un comercio en UNA de sus direcciones. El mapa dibuja un pin por comercio y
 * dirección: si el comercio tiene varias sucursales aparece en cada una (con
 * las mismas promos, porque las promos no dependen de la dirección). Si varias
 * promos comparten la misma dirección, se agrupan en un solo pin con la
 * cantidad. Cada `Pin` conserva la categoría de su promo para el filtro.
 */
interface Grupo {
  sellerId: string;
  direccionId: string;
  businessName: string;
  direccion: string | null;
  lat: number;
  lon: number;
  logoUrl: string | null;
  promos: Pin[];
}

/**
 * Límites del mapa: Argentina continental + Tierra del Fuego, con un margen
 * chico para que ninguna ciudad quede pegada al borde. Deja afuera la
 * Antártida (reclamada, pero a otro nivel de zoom) y corta el océano y los
 * países vecinos. Se usa como `maxBounds` y para calcular el zoom mínimo.
 * Va como pares [lat, lon] porque Leaflet se importa dinámicamente.
 */
const AR_BOUNDS: [[number, number], [number, number]] = [
  [-55.6, -73.9],
  [-21.2, -53.1],
];

/** Escapa lo que viene de la base (nombre de comercio, título de la promo)
 * antes de meterlo en el HTML del pin y del popup. */
function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Un pin por sucursal con el total filtrado y un enlace al perfil. */
export default function MapView({ focusSellerId }: { focusSellerId?: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const userMarkerRef = useRef<any>(null);
  const [pins, setPins] = useState<Pin[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCat, setSelectedCat] = useState<string | null>(null);
  const [userLoc, setUserLoc] = useState<{ lat: number; lon: number } | null>(null);
  const [mapError, setMapError] = useState(false);
  // Estado del botón "mi ubicación": `locating` mientras pide el GPS y
  // `locError` para el aviso cuando no hay permiso o falla.
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  // Evita recentrar automáticamente cada vez que cambian los pines/filtros:
  // solo lo hace la primera vez con una ubicación conocida (coords de ciudad
  // o geolocalización). El `focusSellerId` sigue pudiendo centrar en un pin.
  const initialCenteredRef = useRef(false);

  // Filtrar por categoría (una por vez). `null` = mostrar todas.
  const effectivePins = useMemo(() => {
    if (!selectedCat) return pins;
    return pins.filter(pin =>
      classifyProduct(pin.title, groupForName(pin.categoria ?? '')).group === selectedCat);
  }, [pins, selectedCat]);

  // Un comercio = un pin por dirección. Se agrupa lo que quedó después del
  // filtro de categoría (cada promo mantiene su propia categoría), así el
  // globito con la cantidad refleja lo que se está viendo en esa dirección.
  // El pin usa el logo del comercio.
  const grupos = useMemo(() => {
    const porComercio = new Map<string, Grupo>();
    for (const pin of effectivePins) {
      const direccionId = pin.direccion_id ?? `${pin.lat},${pin.lon}`;
      const key = `${pin.seller_id}:${direccionId}`;
      let grupo = porComercio.get(key);
      const logoUrl = pin.logo_url ?? pin.promo?.seller?.logo_url ?? null;
      if (!grupo) {
        grupo = {
          sellerId: pin.seller_id,
          direccionId,
          businessName: pin.business_name,
          direccion: pin.direccion ?? null,
          lat: pin.lat,
          lon: pin.lon,
          logoUrl,
          promos: [],
        };
        porComercio.set(key, grupo);
      } else if (!grupo.logoUrl && logoUrl) {
        grupo.logoUrl = logoUrl;
      }
      grupo.promos.push(pin);
    }
    return [...porComercio.values()];
  }, [effectivePins]);

  const toolbar = (
    <div className="map-tools">
      <div id="map-categories" role="group" aria-label="Filtrar por categoría"
        onWheel={event => {
          if (!event.deltaX && !event.shiftKey && !event.ctrlKey) {
            event.currentTarget.scrollLeft += event.deltaY;
          }
        }}>
        <button type="button" onClick={() => setSelectedCat(null)} aria-pressed={!selectedCat}>
          <img src="/filtros/todas.webp" width="23" height="23" alt="" />Todas
        </button>
        {catalog.map(c => (
          <button key={c.slug} type="button" aria-pressed={selectedCat === c.slug}
            onClick={event => {
              setSelectedCat(c.slug);
              event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            }}>
            <span className="catalog-photo w-7" aria-hidden="true"
              style={{ '--photo': photoPosition(c.photo) } as React.CSSProperties} />
            {c.name}
          </button>
        ))}
      </div>
    </div>
  );

  // 1) Cargar pines de la ciudad actual
  useEffect(() => {
    const cookieMatch = document.cookie.match(/(?:^|; )promosapp_city=([^;]+)/);
    const city = cookieMatch ? decodeURIComponent(cookieMatch[1]) : localStorage.getItem('promosapp_city');
    if (!city) {
      setLoading(false);
      return;
    }
    const params = new URLSearchParams({ ciudad: city });
    try {
      const cached = localStorage.getItem('promosapp_coords');
      if (cached) {
        const c = JSON.parse(cached);
        if (typeof c?.lat === 'number' && typeof c?.lon === 'number') {
          params.set('lat', String(c.lat));
          params.set('lon', String(c.lon));
        }
      }
    } catch {
      /* coords corruptas: se piden pines sin distancia */
    }
    fetch(`/api/map-pins?${params.toString()}`)
      .then((r) => r.json())
      .then((data: Pin[]) => setPins(Array.isArray(data) ? data : []))
      .finally(() => setLoading(false));
  }, []);

  // Ubicación del usuario para el pin "Mi ubicación": primero usa la que ya
  // quedó guardada al elegir ciudad (promosapp_coords); si no hay, intenta
  // geolocalización del navegador y la guarda como fallback.
  useEffect(() => {
    const cached = localStorage.getItem('promosapp_coords');
    if (cached) {
      try {
        const c = JSON.parse(cached);
        if (typeof c?.lat === 'number' && typeof c?.lon === 'number') {
          setUserLoc({ lat: c.lat, lon: c.lon });
          return;
        }
      } catch {
        /* coords corruptas: ignorar y probar con geolocalización */
      }
    }
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const loc = { lat: pos.coords.latitude, lon: pos.coords.longitude };
          try {
            localStorage.setItem('promosapp_coords', JSON.stringify(loc));
          } catch {
            /* almacenamiento no disponible */
          }
          setUserLoc(loc);
        },
        () => {
          /* sin permiso o error: no se muestra pin */
        },
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 },
      );
    }
  }, []);

  // Botón GPS: centra y acerca el mapa a la ubicación del usuario. Pide una
  // lectura fresca al navegador y, si no hay permiso o falla, cae a la última
  // ubicación conocida (la del pin azul) para que el botón nunca quede muerto.
  const centrarEnUbicacion = () => {
    const map = mapRef.current;
    if (!map) return;
    setLocError(null);
    setLocating(true);

    const ir = (lat: number, lon: number) => {
      // Si ya estábamos más cerca que 16, no alejamos al usuario.
      map.flyTo([lat, lon], Math.max(16, map.getZoom()), { duration: 0.8 });
    };

    const usarGuardada = () => {
      if (userLoc) ir(userLoc.lat, userLoc.lon);
      else setLocError('No pudimos obtener tu ubicación.');
    };

    if (!('geolocation' in navigator)) {
      setLocating(false);
      usarGuardada();
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const loc = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        try {
          localStorage.setItem('promosapp_coords', JSON.stringify(loc));
        } catch {
          /* almacenamiento no disponible */
        }
        setUserLoc(loc);
        setLocating(false);
        ir(loc.lat, loc.lon);
      },
      () => {
        setLocating(false);
        usarGuardada();
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    );
  };

  // El aviso de error se borra solo a los 5s.
  useEffect(() => {
    if (!locError) return;
    const t = setTimeout(() => setLocError(null), 5000);
    return () => clearTimeout(t);
  }, [locError]);

  // 2) Inicializar el mapa y dibujar los pines una vez que los tenemos
  useEffect(() => {
    if (!containerRef.current || loading) return;

    let cancelled = false;
    let clearZoomListener: (() => void) | undefined;

    import('leaflet').then((L) => {
      if (cancelled || !containerRef.current) return;

      // Pin de la app rojo con borde blanco y la imagen (logo) del comercio
      // adentro, sin los íconos default de Leaflet. El tamaño escala con el
      // zoom: más chico al alejar, más grande al acercar. Si el comercio no
      // tiene logo, cae a la inicial de su nombre. Si tiene más de una promo
      // activa, el pin lleva un indicador amarillo con la cantidad.
      const pinSize = (zoom: number) => {
        const factor = Math.min(1.6, Math.max(0.6, Math.pow(1.13, zoom - 13)));
        return Math.round(39 * factor);
      };

      const buildPin = (
        logoUrl: string | null | undefined,
        businessName: string,
        size: number,
        promos: number,
      ) => {
        // El aro blanco escala con el pin: a tamaños chicos un borde fijo se
        // come la imagen.
        const ring = Math.max(3, Math.round(size * 0.065));
        const logoSize = Math.round(size * 0.74);
        const logoOffset = Math.round((size - logoSize) / 2);
        const inner = logoUrl
          ? `<span class="app-pin-logo" style="position:absolute;left:${logoOffset}px;top:${logoOffset}px;width:${logoSize}px;height:${logoSize}px;display:block;overflow:hidden;border-radius:999px;background:#fff;box-shadow:0 1px 2px rgba(35,31,26,0.28);pointer-events:none;"><img src="${esc(logoUrl)}" alt="" draggable="false" style="display:block;width:100%;height:100%;object-fit:cover;" /></span>`
          : `<span class="app-pin-logo app-pin-initial" style="position:absolute;left:${logoOffset}px;top:${logoOffset}px;width:${logoSize}px;height:${logoSize}px;display:grid;place-items:center;overflow:hidden;border-radius:999px;background:#fff;color:#EF1619;font-family:'Google Sans Flex',system-ui,sans-serif;font-size:${Math.round(logoSize * 0.55)}px;font-weight:800;line-height:1;pointer-events:none;">${esc((businessName || '?').trim().charAt(0).toUpperCase() || '?')}</span>`;

        // Silueta única de pin (globo + cola en un solo path): así el borde
        // blanco recorre todo el contorno por fuera y no queda una línea
        // blanca interna separando el globo de la cola. La cola es tangente al
        // círculo en los puntos de unión, por lo que la transición es suave.
        const center = size / 2;
        const radius = size / 2 - ring / 2;
        const phi = (48 * Math.PI) / 180;
        const total = Math.round(center + radius / Math.cos(phi) + ring / 2);
        const tipY = total - ring / 2;
        const joinX = radius * Math.sin(phi);
        const joinY = center + radius * Math.cos(phi);
        const pinPath = `M ${(center + joinX).toFixed(2)} ${joinY.toFixed(2)} A ${radius.toFixed(2)} ${radius.toFixed(2)} 0 1 0 ${(center - joinX).toFixed(2)} ${joinY.toFixed(2)} L ${center.toFixed(2)} ${tipY.toFixed(2)} Z`;

        const b = Math.max(18, Math.round(size * 0.5));
        const badge = promos > 1
          ? `<span style="position:absolute;top:${-Math.round(b * 0.26)}px;right:${-Math.round(b * 0.3)}px;box-sizing:border-box;display:grid;place-items:center;min-width:${b}px;height:${b}px;padding:0 ${Math.round(b * 0.2)}px;border-radius:999px;background:#ffe16a;border:2px solid #fff;box-shadow:0 2px 5px #47160835;color:#451905;font-family:'Google Sans Flex',system-ui,sans-serif;font-size:${Math.round(b * 0.55)}px;font-weight:850;line-height:1;">${promos}</span>`
          : '';

        // La sombra va en el contenedor con `drop-shadow` para que siga la
        // silueta del pin completo. `stroke-linejoin: round` redondea la punta.
        return L.divIcon({
          className: 'app-pin',
          html: `<div class="app-pin-body" style="position:relative;width:${size}px;height:${total}px;">
            <svg width="${size}" height="${total}" viewBox="0 0 ${size} ${total}" style="position:absolute;left:0;top:0;display:block;overflow:visible;" aria-hidden="true">
              <defs>
                <radialGradient id="app-pin-grad-${size}" cx="32%" cy="26%" r="78%">
                  <stop offset="0%" stop-color="#F44B4E" />
                  <stop offset="55%" stop-color="#EF1619" />
                  <stop offset="100%" stop-color="#C41214" />
                </radialGradient>
              </defs>
              <path d="${pinPath}" fill="url(#app-pin-grad-${size})" stroke="#fff" stroke-width="${ring}" stroke-linejoin="round" />
            </svg>
            ${inner}
            ${badge}
          </div>`,
          iconSize: [size, total],
          iconAnchor: [size / 2, total],
          popupAnchor: [0, -total],
        });
      };

      const buildPopup = (grupo: Grupo) => {
        const el = document.createElement('div');
        const cantidad = grupo.promos.length;
        const totalUbicaciones = grupo.promos.find((p) => p.promo?.seller.addresses?.length)?.promo?.seller.addresses?.length ?? 1;
        const extraUbicaciones = extraLocationsLabel(totalUbicaciones);
        const detalle = [
          grupo.direccion,
          extraUbicaciones,
        ]
          .filter(Boolean)
          .join(' · ');
        const logo = grupo.logoUrl;
        const inicial = (grupo.businessName || '?').charAt(0).toUpperCase();
        el.innerHTML = `
          <a href="/comercio/${encodeURIComponent(grupo.sellerId)}" class="map-store flex items-center gap-3 px-3.5 py-3 pr-10">
            <span class="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-white ring-1 ring-sand-300">
              ${logo
                ? `<img src="${esc(logo)}" alt="" loading="lazy" class="h-full w-full object-cover" />`
                : `<span class="text-base font-bold text-brand">${esc(inicial)}</span>`}
            </span>
            <span class="flex min-w-0 flex-col gap-0.5">
              <p class="truncate text-[15px] font-bold leading-tight text-ink">${esc(grupo.businessName)}</p>
              ${detalle ? `<p class="text-[11px] leading-tight text-ink-soft">${esc(detalle)}</p>` : ''}
              <strong class="mt-1 text-xs text-[#ffef99]">${cantidad === 1 ? '1 promo activa' : cantidad + ' promos activas'}</strong>
            </span>
          </a>
        `;
        return el;
      };

      if (!mapRef.current) {
        const bounds = L.latLngBounds(AR_BOUNDS);
        // Al cargar el mapa, centrar en la ubicación guardada del usuario/ciudad
        // (promosapp_coords) cuando exista; si hay pines de esa ciudad usar el
        // primer pin como fallback, sino caer en Buenos Aires. El zoom 14 es
        // lo suficientemente cercano para ver la zona sin quedarse a nivel de
        // manzana cuando aún no hay pines.
        let center: [number, number] = [-34.6037, -58.3816];
        let zoom = 13;
        try {
          const cached = localStorage.getItem('promosapp_coords');
          if (cached) {
            const c = JSON.parse(cached);
            if (typeof c?.lat === 'number' && typeof c?.lon === 'number') {
              center = [c.lat, c.lon];
              zoom = 14;
            }
          }
        } catch {
          /* ignore */
        }
        if (grupos[0]) {
          // Si hay pines, priorizar el primer pin de la ciudad (puede ser más
          // preciso que el centro guardado). Se mantiene el zoom cercano.
          center = [grupos[0].lat, grupos[0].lon];
          zoom = 14;
        }
        // `maxBounds` encierra el mapa en Argentina (continental + Tierra del
        // Fuego, con margen); la viscosidad 1 lo clava, así no se puede
        // arrastrar hacia países vecinos ni al océano.
        mapRef.current = L.map(containerRef.current, {
          zoomControl: false,
          attributionControl: false,
          maxBounds: bounds,
          maxBoundsViscosity: 1,
          minZoom: 4,
          maxZoom: 18,
        }).setView(center, zoom);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors',
          maxZoom: 19,
        }).addTo(mapRef.current);

      }

      const map = mapRef.current;

      // Zoom mínimo dinámico: el menor zoom en el que Argentina todavía cubre
      // el viewport. Con un valor fijo, en pantallas anchas al alejarse
      // entrarían Chile/Brasil/océano por los costados; y en mobile un fijo
      // alto impediría ver el país entero. Se recalcula al redimensionar.
      const aplicarMinZoom = () => {
        const size = map.getSize();
        if (!size.x || !size.y) return;
        const bounds = L.latLngBounds(AR_BOUNDS);
        // Tamaño de los límites en píxeles al zoom 0; a zoom z se multiplica
        // por 2^z, así que el zoom necesario sale de log2(viewport / límites).
        const sw = map.project(bounds.getSouthWest(), 0);
        const ne = map.project(bounds.getNorthEast(), 0);
        const anchoLimites = Math.abs(ne.x - sw.x);
        const altoLimites = Math.abs(ne.y - sw.y);
        if (!anchoLimites || !altoLimites) return;
        const z = Math.ceil(
          Math.max(Math.log2(size.x / anchoLimites), Math.log2(size.y / altoLimites)) - 1e-9,
        );
        map.setMinZoom(z);
        if (map.getZoom() < z) map.setZoom(z, { animate: false });
      };
      aplicarMinZoom();
      // El efecto se re-ejecuta cuando cambian pines/ubicación; se reemplaza
      // el handler anterior en vez de acumular uno nuevo por corrida.
      map.off('resize');
      map.on('resize', aplicarMinZoom);

      // Al cargar por primera vez, si tenemos coordenadas guardadas de la
      // ciudad/usuario pero el mapa aún no se centró ahí (y no hay un
      // focusSellerId que obligue a ir a otro lado), reciente.
      if (!initialCenteredRef.current && !focusSellerId) {
        try {
          const cached = localStorage.getItem('promosapp_coords');
          if (cached) {
            const c = JSON.parse(cached);
            if (typeof c?.lat === 'number' && typeof c?.lon === 'number') {
              map.setView([c.lat, c.lon], 14, { animate: false });
              initialCenteredRef.current = true;
            }
          }
        } catch {
          /* ignore */
        }
        if (!initialCenteredRef.current && grupos[0]) {
          map.setView([grupos[0].lat, grupos[0].lon], 14, { animate: false });
          initialCenteredRef.current = true;
        } else if (!initialCenteredRef.current && userLoc) {
          map.setView([userLoc.lat, userLoc.lon], 14, { animate: false });
          initialCenteredRef.current = true;
        } else if (!initialCenteredRef.current) {
          initialCenteredRef.current = true;
        }
      }

      // Pin "Mi ubicación": punto azul con anillo pulsante, siempre arriba de
      // los pines de promos. Se crea una sola vez y se actualiza si cambia.
      if (userLoc) {
        const size = 20;
        if (userMarkerRef.current) {
          userMarkerRef.current.setLatLng([userLoc.lat, userLoc.lon]);
        } else {
          userMarkerRef.current = L.marker([userLoc.lat, userLoc.lon], {
            icon: L.divIcon({
              className: 'app-user-pin',
              html: '<div class="user-loc-pin"><span class="user-loc-pulse"></span><span class="user-loc-dot"></span></div>',
              iconSize: [size, size],
              iconAnchor: [size / 2, size / 2],
            }),
            interactive: false,
            keyboard: false,
          }).addTo(map);
        }
        const el = userMarkerRef.current.getElement();
        if (el) el.style.zIndex = '2000';
      }

      map.eachLayer((layer: any) => {
        if (layer instanceof L.Marker && layer !== userMarkerRef.current) map.removeLayer(layer);
      });
      const markers: any[] = [];

      grupos.forEach((grupo) => {
        const marker = L.marker([grupo.lat, grupo.lon], {
          icon: buildPin(grupo.logoUrl, grupo.businessName, pinSize(map.getZoom()), grupo.promos.length),
          title: grupo.businessName,
          alt: grupo.businessName,
        })
          .addTo(map)
          .bindPopup(buildPopup(grupo), { className: 'app-popup', maxWidth: 360, minWidth: 240, autoPanPaddingTopLeft: [12, 82], autoPanPaddingBottomRight: [12, 94] });
        (marker as any).logoUrl = grupo.logoUrl;
        (marker as any).businessName = grupo.businessName;
        (marker as any).promos = grupo.promos.length;
        markers.push(marker);
        if (focusSellerId && grupo.sellerId === focusSellerId) {
          map.setView([grupo.lat, grupo.lon], 15, { animate: false });
          marker.openPopup();
        }
      });

      // Redimensionar los pines según el zoom actual.
      const resizePins = () => {
        const z = map.getZoom();
        markers.forEach((m) =>
          m.setIcon(buildPin(m.logoUrl, m.businessName, pinSize(z), m.promos)),
        );
      };
      map.on('zoomend', resizePins);
      clearZoomListener = () => map.off('zoomend', resizePins);
    }).catch(() => {
      // Si el chunk de Leaflet no carga (caché de Vite desactualizada, red
      // caída) el contenedor queda vacío sin explicación: se avisa y se ofrece
      // recargar en vez de dejar un rectángulo en blanco.
      if (!cancelled) setMapError(true);
    });

    return () => {
      cancelled = true;
      clearZoomListener?.();
    };
  }, [grupos, loading, focusSellerId, userLoc]);

  useEffect(() => {
    return () => {
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  if (loading) {
    return (
      <>
        <div className="grid h-full place-items-center text-ink-soft">Cargando mapa…</div>
      </>
    );
  }

  return (
    <>
      <style>{`
        /* Cursor del mapa en rojo: la manito negra del sistema se pierde sobre
           el gris de los tiles. Se reemplaza por una flecha roja con contorno
           blanco (se lee sobre cualquier zona del mapa) y el punto activo en
           la punta. Los pines conservan el cursor pointer de Leaflet porque
           son clickeables. */
        .leaflet-container.leaflet-grab {
          cursor: url("data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='26'%20height='26'%20viewBox='0%200%2026%2026'%3E%3Cpath%20d='M4%202.5L4%2020L8.9%2015.4L11.9%2022.3L15.1%2021L12.1%2014.2L18.6%2014.2Z'%20fill='%23EF1619'%20stroke='%23FFFFFF'%20stroke-width='2'%20stroke-linejoin='round'/%3E%3C/svg%3E") 4 2, grab;
        }
        .leaflet-container.leaflet-dragging.leaflet-grab {
          cursor: url("data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='26'%20height='26'%20viewBox='0%200%2026%2026'%3E%3Cpath%20d='M4%202.5L4%2020L8.9%2015.4L11.9%2022.3L15.1%2021L12.1%2014.2L18.6%2014.2Z'%20fill='%23C41214'%20stroke='%23FFFFFF'%20stroke-width='2'%20stroke-linejoin='round'/%3E%3C/svg%3E") 4 2, grabbing;
        }
        .app-user-pin { background: transparent; border: none; }
        /* Pin de comercio: crece apenas al pasar el mouse (anclado en la punta,
           así no se mueve del lugar) y se resalta el globo. */
        .app-pin { background: transparent; border: none; }
        /* Leaflet le pone z-index: 200 a todo svg dentro del mapa; eso hacía que
           el svg del pin tapara el globito con la cantidad de promos y el
           ícono. El svg del pin queda debajo y los spans (ícono y globito)
           encima, en orden del DOM. */
        .app-pin .app-pin-body > svg { z-index: 0; }
        .app-pin .app-pin-body > span { z-index: 1; }
        .app-pin .app-pin-body {
          /* La sombra va acá (y no inline) para que el hover pueda cambiarla:
             un estilo inline le gana a la regla :hover. */
          filter: drop-shadow(0 2px 3px rgba(35,31,26,0.3));
          transform-origin: 50% 100%;
          transition: transform 0.16s ease, filter 0.16s ease;
        }
        .app-pin:hover .app-pin-body,
        .app-pin:focus-visible .app-pin-body {
          transform: scale(1.08);
          filter: drop-shadow(0 4px 7px rgba(35,31,26,0.4));
        }
        .user-loc-pin { position: relative; width: 100%; height: 100%; }
        .user-loc-dot {
          position: absolute; inset: 0; border-radius: 9999px;
          background: #2563eb; border: 2px solid #fff;
          box-shadow: 0 1px 4px rgba(0,0,0,0.35);
        }
        .user-loc-pulse {
          position: absolute; inset: -7px; border-radius: 9999px;
          background: rgba(37,99,235,0.35);
          animation: app-user-pulse 1.8s ease-out infinite;
        }
        @keyframes app-user-pulse {
          0% { transform: scale(0.55); opacity: 0.9; }
          100% { transform: scale(1.4); opacity: 0; }
        }
        /* El banner ocupa todo el popup. */
        .app-popup .leaflet-popup-content-wrapper {
          padding: 0;
          border-radius: 22px;
          overflow: hidden;
          box-shadow: 0 10px 30px rgba(35,31,26,0.22);
        }
        .app-popup .leaflet-popup-content {
          margin: 0;
          width: min(19rem, 80vw);
          line-height: normal;
          font-family: 'Google Sans Flex', system-ui, sans-serif;
        }
        /* Leaflet trae margin: 17px 0 para los párrafos del popup: separaba
           muchísimo el nombre del comercio de la cantidad de promos. */
        .app-popup .leaflet-popup-content p {
          margin: 0;
        }
        .app-popup .leaflet-popup-tip {
          background: #e41820;
          box-shadow: none;
        }
        .app-popup a.leaflet-popup-close-button {
          top: 10px;
          right: 9px;
          background:white;
          width: 28px;
          height: 28px;
          padding: 0;
          border-radius: 9999px;
          color: #5B564E;
          font-size: 18px;
          font-weight: 400;
          line-height: 28px;
          text-align: center;
          transition: background-color 0.15s ease;
        }
        .app-popup a.leaflet-popup-close-button:hover {
          background: #ffea9c;
          color: #231F1A;
        }
      `}</style>
      {toolbar}
      {mapError && (
        <div className="pointer-events-none absolute inset-x-0 top-[84px] z-[1000] flex justify-center px-3">
          <p className="pointer-events-auto rounded-full bg-ink px-4 py-2 text-sm font-medium text-white shadow-card">
            No se pudo cargar el mapa.{' '}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="underline underline-offset-2 hover:text-offer"
            >
              Recargar
            </button>
          </p>
        </div>
      )}

      {!mapError && effectivePins.length === 0 && (
          <div className="pointer-events-none absolute inset-x-0 top-[84px] z-[1000] flex justify-center px-3">
            <p className="rounded-full bg-ink/80 px-4 py-1.5 text-sm font-medium text-white">
              {selectedCat ? 'No hay promos de esa categoría en tu ciudad.' : 'No hay promos en el mapa de esta ciudad.'}
            </p>
          </div>
      )}

      <div ref={containerRef} className="promo-map h-full w-full" />
      <a className="map-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap</a>

      <div className="map-navigation">
        <div className="map-zoom">
          <button type="button" aria-label="Acercar mapa" onClick={() => mapRef.current?.zoomIn()}>+</button>
          <button type="button" aria-label="Alejar mapa" onClick={() => mapRef.current?.zoomOut()}>−</button>
        </div>
        <button type="button" onClick={centrarEnUbicacion} disabled={locating}
          aria-label="Centrar en mi ubicación" title="Centrar en mi ubicación" className="map-locate">
          {locating ? <span className="h-6 w-6 animate-spin rounded-full border-2 border-white/35 border-t-white" /> : (
            <svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3" fill="currentColor"/>
              <path d="M12 1v3m0 16v3M1 12h3m16 0h3"/>
            </svg>
          )}
        </button>
      </div>

      {locError && (
        <div className="pointer-events-none absolute bottom-[calc(var(--dock-space)+4.5rem)] right-3 z-[1000] max-w-[15rem] rounded-card bg-ink px-3 py-2 text-xs font-medium leading-snug text-white shadow-card">
          {locError}
        </div>
      )}
    </>
  );
}
