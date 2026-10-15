import { useEffect, useMemo, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import type { CategoryData, PromoCardData } from '../lib/promos';

interface Pin {
  id: string;
  title: string;
  promo_price: number | null;
  seller_id: string;
  business_name: string;
  lat: number;
  lon: number;
  categoria?: string | null;
  /** Card completa (imagen, precios, descripción, logo), para que el Drawer
   * abierto desde el mapa muestre la misma vista que desde la Home. */
  promo?: PromoCardData | null;
}

const fmt = (n: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n);

// Mismo normalizador que promosapp_normalize (minúscula, sin acentos, ñ->n,
// ç->c) para comparar el nombre de la categoría con el campo `categoria` de
// los pins que devuelve map_promos.
function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/[áàäâã]/g, 'a')
    .replace(/[éèëê]/g, 'e')
    .replace(/[íìïî]/g, 'i')
    .replace(/[óòöôõ]/g, 'o')
    .replace(/[úùüû]/g, 'u')
    .replace(/ñ/g, 'n')
    .replace(/ç/g, 'c');
}

/**
 * MapScreen (flujo 5): accesible desde la Home o desde "Ver en mapa" de una
 * promo. Al tocar un pin se ve un preview (popup de Leaflet) con botón
 * "Ver más" que abre el Drawer de PromoView (mismo evento que usan las
 * PromoCard de la Home).
 */
export default function MapView({ focusSellerId, categories = [] }: { focusSellerId?: string; categories?: CategoryData[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const userMarkerRef = useRef<any>(null);
  const [pins, setPins] = useState<Pin[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCat, setSelectedCat] = useState<string | null>(null);
  const [userLoc, setUserLoc] = useState<{ lat: number; lon: number } | null>(null);

  // Filtrar por categoría (una por vez). `null` = mostrar todas.
  const effectivePins = useMemo(() => {
    if (!selectedCat) return pins;
    const catName = categories.find((c) => c.id === selectedCat)?.nombre ?? '';
    const normCat = norm(catName);
    return pins.filter((p) => (p.categoria ?? '') === normCat);
  }, [pins, selectedCat, categories]);

  const chipCls = (id: string | null) =>
    `flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
      selectedCat === id ? 'bg-brand text-white shadow-sm' : 'bg-white text-ink-soft hover:bg-sand-200'
    }`;

  // 1) Cargar pines de la ciudad actual
  useEffect(() => {
    const cookieMatch = document.cookie.match(/(?:^|; )promosapp_city=([^;]+)/);
    const city = cookieMatch ? decodeURIComponent(cookieMatch[1]) : localStorage.getItem('promosapp_city');
    if (!city) {
      setLoading(false);
      return;
    }
    fetch(`/api/map-pins?ciudad=${encodeURIComponent(city)}`)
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

  // 2) Inicializar el mapa y dibujar los pines una vez que los tenemos
  useEffect(() => {
    if (!containerRef.current || loading) return;

    let cancelled = false;

    import('leaflet').then((L) => {
      if (cancelled || !containerRef.current) return;

      // Pin de la app con el ícono real de la categoría (mismo webp que usa la
      // Home), sin los íconos default de Leaflet. El tamaño escala con el zoom:
      // más chico al alejar, más grande al acercar.
      const pinSize = (zoom: number) => {
        const factor = Math.min(1.6, Math.max(0.6, Math.pow(1.13, zoom - 13)));
        return Math.round(34 * factor);
      };

      const buildPin = (categoria: string | null | undefined, size: number) => {
        const cat = categories.find((c) => norm(c.nombre) === (categoria ?? ''));
        const img = cat?.image_url ?? null;
        const imgSize = Math.round(size * 0.82);
        const inner = img
          ? `<img src="${img}" alt="" style="width:${imgSize}px;height:${imgSize}px;object-fit:contain;display:block;" />`
          : `<span style="font-size:${Math.round(size * 0.44)}px;font-weight:700;color:#D6293B;">${(categoria ?? '?').charAt(0).toUpperCase()}</span>`;
        const tail = Math.round(size * 0.24);
        const total = size + tail;
        const tW = Math.round(size * 0.18);
        return L.divIcon({
          className: 'app-pin',
          html: `<div style="position:relative;width:${size}px;height:${total}px;">
            <div style="width:${size}px;height:${size}px;border-radius:50%;background:#fff;display:grid;place-items:center;box-shadow:0 2px 6px rgba(35,31,26,0.35);border:2px solid #fff;overflow:hidden;">${inner}</div>
            <div style="position:absolute;left:50%;top:${size - 2}px;transform:translateX(-50%);width:0;height:0;border-left:${tW}px solid transparent;border-right:${tW}px solid transparent;border-top:${tail}px solid #D6293B;"></div>
          </div>`,
          iconSize: [size, total],
          iconAnchor: [size / 2, total],
          popupAnchor: [0, -total],
        });
      };

      if (!mapRef.current) {
        const center: [number, number] = effectivePins[0] ? [effectivePins[0].lat, effectivePins[0].lon] : [-34.6037, -58.3816];
        // Mapa lo más limpio posible: sin controles de zoom ni atribución.
        mapRef.current = L.map(containerRef.current, {
          zoomControl: false,
          attributionControl: false,
        }).setView(center, 13);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors',
          maxZoom: 19,
        }).addTo(mapRef.current);

        const tilePane = containerRef.current.querySelector('.leaflet-tile-pane') as HTMLElement | null;
        if (tilePane) tilePane.style.filter = 'grayscale(1) contrast(1.05) brightness(1.05)';
      }

      const map = mapRef.current;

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

      effectivePins.forEach((pin) => {
        const popupEl = document.createElement('div');
        popupEl.innerHTML = `
          <p style="font-weight:600;margin:0 0 2px">${pin.business_name}</p>
          <p style="margin:0 0 4px">${pin.title}</p>
          ${pin.promo_price != null ? `<p style="margin:0 0 8px;color:#D6293B;font-weight:700">${fmt(pin.promo_price)}</p>` : ''}
        `;
        const btn = document.createElement('button');
        btn.textContent = 'Ver más';
        btn.style.cssText =
          'background:#D6293B;color:#fff;border:none;border-radius:8px;padding:6px 12px;font-weight:600;cursor:pointer';
        btn.onclick = () => {
          window.dispatchEvent(
            new CustomEvent('promosapp:open-promo', {
              detail: pin.promo
                ? { ...pin.promo, fromMap: true }
                : {
                    id: pin.id,
                    title: pin.title,
                    image_url: null,
                    original_price: null,
                    promo_price: pin.promo_price,
                    is_gold: false,
                    fromMap: true,
                    seller: { id: pin.seller_id, business_name: pin.business_name, city: '' },
                  },
            }),
          );
        };
        popupEl.appendChild(btn);

        const marker = L.marker([pin.lat, pin.lon], { icon: buildPin(pin.categoria, pinSize(map.getZoom())) })
          .addTo(map)
          .bindPopup(popupEl);
        (marker as any).categoria = pin.categoria;
        markers.push(marker);
        if (focusSellerId && pin.seller_id === focusSellerId) {
          marker.openPopup();
          map.setView([pin.lat, pin.lon], 15);
        }
      });

      // Redimensionar los pines según el zoom actual.
      map.on('zoomend', () => {
        const z = map.getZoom();
        markers.forEach((m) => m.setIcon(buildPin(m.categoria, pinSize(z))));
      });
    });

    return () => {
      cancelled = true;
    };
  }, [effectivePins, loading, focusSellerId, userLoc]);

  useEffect(() => {
    return () => {
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  if (loading) {
    return (
      <>
        {categories.length > 0 && (
          <div className="pointer-events-none absolute inset-x-0 top-3 z-[1000] flex justify-center px-3">
            <div className="pointer-events-auto flex max-w-full items-center gap-1.5 overflow-x-auto rounded-full bg-white/95 p-1.5 shadow-card backdrop-blur-sm">
              <span className="px-2 text-xs font-semibold text-ink-soft">Categorías</span>
            </div>
          </div>
        )}
        <div className="grid h-full place-items-center text-ink-soft">Cargando mapa…</div>
      </>
    );
  }

  return (
    <>
      <style>{`
        .app-user-pin { background: transparent; border: none; }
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
      `}</style>
      {/* Filtro por categoría, flotando sobre el mapa */}
      {categories.length > 0 && (
        <div className="pointer-events-none absolute inset-x-0 top-3 z-[1000] flex justify-center px-3">
          <div className="pointer-events-auto flex max-w-full items-center gap-1.5 overflow-x-auto rounded-full bg-white/95 p-1.5 shadow-card backdrop-blur-sm [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <button type="button" onClick={() => setSelectedCat(null)} className={chipCls(null)}>
              {/* El ícono ya está recortado a su tinta, así que `object-contain`
                  (y no `cover`) para no cortarlo: es vertical. */}
              <img src="/filtros/todas.webp" alt="" className="h-5 w-auto shrink-0 object-contain" loading="lazy" />
              <span>Todas</span>
            </button>
            {categories.map((c) => (
              <button key={c.id} type="button" onClick={() => setSelectedCat(c.id)} className={chipCls(c.id)}>
                {c.image_url && (
                  <img src={c.image_url} alt="" className="h-5 w-5 shrink-0 rounded-full object-cover" loading="lazy" />
                )}
                <span>{c.nombre}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {loading ? null : effectivePins.length === 0 ? (
        selectedCat ? (
          <div className="pointer-events-none absolute inset-x-0 top-24 z-[1000] flex justify-center px-3">
            <p className="rounded-full bg-ink/80 px-4 py-1.5 text-sm font-medium text-white">
              No hay promos de esa categoría en tu ciudad.
            </p>
          </div>
        ) : (
          <div className="grid h-full place-items-center px-4 text-center text-ink-soft">
            No hay promociones activas con ubicación en tu ciudad todavía.
          </div>
        )
      ) : null}

      <div ref={containerRef} className="h-full w-full" />
    </>
  );
}
