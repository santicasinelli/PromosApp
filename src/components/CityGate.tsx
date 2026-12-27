import { useEffect, useRef, useState, type FormEvent } from 'react';

type Status = 'idle' | 'resolving';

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
    }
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
      setStatus('idle');
      setErrorMsg('Tu navegador no permite usar la ubicación. Escribí tu ciudad manualmente.');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await fetch(
            `/api/geocode?lat=${pos.coords.latitude}&lon=${pos.coords.longitude}`,
          );
          const data = await res.json();
          if (data.city) {
            persistCity(data.city, { lat: pos.coords.latitude, lon: pos.coords.longitude });
          } else {
            setErrorMsg('No pudimos identificar tu ciudad automáticamente.');
            setStatus('idle');
          }
        } catch {
          setErrorMsg('Hubo un problema resolviendo tu ubicación.');
          setStatus('idle');
        }
      },
      () => {
        setStatus('idle');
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
      onClick={(e) => {
        // Click afuera de la tarjeta (sobre el fondo) cierra el modal.
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div className="card w-full max-w-sm p-6">
        <h2 id="city-gate-title" className="text-xl font-semibold">
          ¿Dónde estás?
        </h2>
        <p className="mt-1 text-sm text-ink-soft">
          Usamos tu ciudad para mostrarte promociones cerca tuyo.
        </p>

        <button
          onClick={detectLocation}
          disabled={status === 'resolving'}
          className="btn-primary mt-5 w-full"
        >
          {status === 'resolving' ? 'Buscando tu ubicación…' : 'Usar mi ubicación actual'}
        </button>

        {/* La ciudad también se puede escribir directamente acá, sin pasar a
            otra pantalla: el autocomplete filtra contra la base de ciudades. */}
        <form onSubmit={submitManual} className="mt-4 flex flex-col gap-2">
          {errorMsg && <p className="text-sm text-brand-dark">{errorMsg}</p>}
          <label htmlFor="manual-city" className="text-sm font-medium text-ink">
            O escribí tu ciudad
          </label>
          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <input
                id="manual-city"
                value={cityQuery}
                onChange={(e) => setCityQuery(e.target.value)}
                placeholder="Ej: Tandil"
                className="input-field h-12"
                autoComplete="off"
              />
              {cityOptions.length > 0 && !selectedCity && (
                <ul className="absolute z-20 mt-1 max-h-48 w-full overflow-auto rounded-card border border-ink-soft/20 bg-white text-sm shadow-lg">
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
            <button
              type="submit"
              disabled={!selectedCity}
              aria-label="Confirmar ciudad"
              title={
                selectedCity
                  ? `Confirmar ${selectedCity.nombre}`
                  : 'Elegí una ciudad de la lista para confirmar'
              }
              className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand text-white transition-colors hover:bg-brand-dark disabled:cursor-not-allowed disabled:bg-sand-200 disabled:text-ink-soft/45"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.6}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m5 12 4.5 4.5L19 7" />
              </svg>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
