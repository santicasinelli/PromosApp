import { useEffect, useRef, useState, type FormEvent } from 'react';

type Status = 'idle' | 'manual' | 'resolving';

interface CityOption {
  id: string;
  nombre: string;
  provincia: string;
  pais: string;
}

interface Props {
  /** Ciudad ya conocida por el server (cookie), si existe. */
  initialCity: string | null;
}

/**
 * Gatekeeper de ubicación (flujo 1 del brief):
 * - Si no hay ciudad en caché, se abre automáticamente y es obligatorio elegir
 *   una (por geolocalización o input manual) para poder ver la Home.
 * - El botón "Ciudad" del Header también dispara este mismo modal para
 *   cambiar de ciudad más adelante.
 */
export default function CityGate({ initialCity }: Props) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<Status>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [cityQuery, setCityQuery] = useState('');
  const [cityOptions, setCityOptions] = useState<CityOption[]>([]);
  const [selectedCity, setSelectedCity] = useState<CityOption | null>(null);
  const cityDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const cached = initialCity ?? localStorage.getItem('promosapp_city');
    if (!cached) setOpen(true);

    const openHandler = () => setOpen(true);
    window.addEventListener('promosapp:open-city-modal', openHandler);
    return () => window.removeEventListener('promosapp:open-city-modal', openHandler);
  }, [initialCity]);

  // Autocomplete de ciudad: solo permite seleccionar ciudades de la DB.
  useEffect(() => {
    setSelectedCity((prev) => (prev && prev.nombre === cityQuery ? prev : null));

    if (cityDebounceRef.current) clearTimeout(cityDebounceRef.current);
    if (cityQuery.trim().length < 2) {
      setCityOptions([]);
      return;
    }
    cityDebounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/ciudades?q=${encodeURIComponent(cityQuery.trim())}`);
        const data = await res.json();
        setCityOptions(Array.isArray(data) ? data : []);
      } catch {
        setCityOptions([]);
      }
    }, 250);
  }, [cityQuery]);

  function pickCity(option: CityOption) {
    setSelectedCity(option);
    setCityQuery(option.nombre);
    setCityOptions([]);
  }

  function persistCity(city: string, coords?: { lat: number; lon: number }) {
    localStorage.setItem('promosapp_city', city);
    document.cookie = `promosapp_city=${encodeURIComponent(city)}; path=/; max-age=${60 * 60 * 24 * 180}`;
    if (coords) {
      localStorage.setItem('promosapp_coords', JSON.stringify(coords));
    } else localStorage.removeItem('promosapp_coords');
    window.dispatchEvent(new CustomEvent('promosapp:city-changed', { detail: { city } }));
    setOpen(false);
    setStatus('idle');
    setCityQuery('');
    setSelectedCity(null);
    setCityOptions([]);
    window.location.reload();
  }

  function detectLocation() {
    setStatus('resolving');
    setErrorMsg(null);

    if (!('geolocation' in navigator)) {
      setStatus('manual');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await fetch(`/api/geocode?lat=${pos.coords.latitude}&lon=${pos.coords.longitude}`);
          const data = await res.json();
          if (data.city) {
            persistCity(data.city, { lat: pos.coords.latitude, lon: pos.coords.longitude });
          } else {
            setErrorMsg('No pudimos identificar tu ciudad automáticamente.');
            setStatus('manual');
          }
        } catch {
          setErrorMsg('Hubo un problema resolviendo tu ubicación.');
          setStatus('manual');
        }
      },
      () => {
        setStatus('manual');
      },
      { enableHighAccuracy: false, timeout: 8000 },
    );
  }

  function submitManual(e: FormEvent) {
    e.preventDefault();
    if (!selectedCity) return;
    persistCity(selectedCity.nombre);
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="city-gate-title"
    >
      <div className="card relative max-h-[92dvh] w-full max-w-md overflow-auto p-6 text-center">
        <img src="/promos/tandil.webp" className="mx-auto mb-4 w-full rounded-2xl" alt="" />
        {localStorage.getItem('promosapp_city') && (
          <button
            className="icon-btn absolute right-3 top-3 text-2xl"
            aria-label="Cerrar"
            onClick={() => setOpen(false)}
          >
            ×
          </button>
        )}
        <h2 id="city-gate-title" className="text-[26px] leading-tight font-extrabold tracking-tight">
          Todas las ofertas en un mismo lugar
        </h2>
        <p className="mt-2 text-sm text-ink-soft">
          Elegí tu ciudad para encontrar las mejores promos cerca de vos.
        </p>

        {status !== 'manual' ? (
          <div className="mt-5 flex flex-col gap-2">
            <button onClick={detectLocation} disabled={status === 'resolving'} className="btn-primary w-full">
              {status === 'resolving' ? 'Buscando tu ubicación…' : 'Usar mi ubicación actual'}
            </button>
            <button onClick={() => persistCity('Tandil')} className="btn-secondary w-full">
              Explorar Tandil sin GPS
            </button>
            <button onClick={() => setStatus('manual')} className="btn-secondary w-full">
              Elegir otra ciudad
            </button>
          </div>
        ) : (
          <form onSubmit={submitManual} className="mt-5 flex flex-col gap-2">
            {errorMsg && <p className="text-sm text-brand-dark">{errorMsg}</p>}
            <label htmlFor="manual-city" className="sr-only">
              Tu ciudad
            </label>
            <div className="relative">
              <input
                id="manual-city"
                autoFocus
                value={cityQuery}
                onChange={(e) => setCityQuery(e.target.value)}
                placeholder="Ej: Tandil"
                className="input-field"
                autoComplete="off"
              />
              {cityOptions.length > 0 && !selectedCity && (
                <ul className="absolute z-10 mt-1 max-h-48 w-full overflow-auto rounded-card border border-ink-soft/20 bg-white text-sm shadow-lg">
                  {cityOptions.map((opt) => (
                    <li key={opt.id}>
                      <button
                        type="button"
                        onClick={() => pickCity(opt)}
                        className="w-full px-3 py-2 text-left hover:bg-ink-soft/10"
                      >
                        {opt.nombre}, {opt.provincia}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <button type="submit" className="btn-primary w-full" disabled={!selectedCity}>
              Confirmar ciudad
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
