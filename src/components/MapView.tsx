import { useEffect, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';

interface Pin {
  promo_id: string;
  title: string;
  promo_price: number | null;
  seller_id: string;
  business_name: string;
  lat: number;
  lon: number;
}

const fmt = (n: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n);

/**
 * MapScreen (flujo 5): accesible desde la Home o desde "Ver en mapa" de una
 * promo. Al tocar un pin se ve un preview (popup de Leaflet) con botón
 * "Ver más" que abre el Drawer de PromoView (mismo evento que usan las
 * PromoCard de la Home).
 */
export default function MapView({ focusSellerId }: { focusSellerId?: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const [pins, setPins] = useState<Pin[]>([]);
  const [loading, setLoading] = useState(true);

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

  // 2) Inicializar el mapa y dibujar los pines una vez que los tenemos
  useEffect(() => {
    if (!containerRef.current || loading) return;

    let cancelled = false;

    import('leaflet').then((L) => {
      if (cancelled || !containerRef.current) return;

      // Pin propio de la app (mismo estilo que ShopMap), sin íconos ajenos.
      const appPin = L.divIcon({
        className: 'app-pin',
        html: `<svg width="28" height="38" viewBox="0 0 28 38" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter: drop-shadow(0 3px 6px rgba(35,31,26,0.35))">
          <path d="M14 0C6.268 0 0 6.268 0 14c0 10.5 14 24 14 24s14-13.5 14-24C28 6.268 21.732 0 14 0Z" fill="#D6293B"/>
          <circle cx="14" cy="14" r="5.5" fill="#fff"/>
        </svg>`,
        iconSize: [28, 38],
        iconAnchor: [14, 37],
      });

      if (!mapRef.current) {
        const center: [number, number] = pins[0] ? [pins[0].lat, pins[0].lon] : [-34.6037, -58.3816];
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
      map.eachLayer((layer: any) => {
        if (layer instanceof L.Marker) map.removeLayer(layer);
      });

      pins.forEach((pin) => {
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
              detail: {
                id: pin.promo_id,
                title: pin.title,
                image_url: null,
                original_price: null,
                promo_price: pin.promo_price,
                is_gold: false,
                seller: { id: pin.seller_id, business_name: pin.business_name, city: '' },
              },
            }),
          );
        };
        popupEl.appendChild(btn);

        const marker = L.marker([pin.lat, pin.lon], { icon: appPin }).addTo(map).bindPopup(popupEl);
        if (focusSellerId && pin.seller_id === focusSellerId) {
          marker.openPopup();
          map.setView([pin.lat, pin.lon], 15);
        }
      });
    });

    return () => {
      cancelled = true;
    };
  }, [pins, loading, focusSellerId]);

  useEffect(() => {
    return () => {
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  if (loading) {
    return <div className="grid h-full place-items-center text-ink-soft">Cargando mapa…</div>;
  }

  if (pins.length === 0) {
    return (
      <div className="grid h-full place-items-center px-4 text-center text-ink-soft">
        No hay promociones activas con ubicación en tu ciudad todavía.
      </div>
    );
  }

  return <div ref={containerRef} className="h-full w-full" />;
}
