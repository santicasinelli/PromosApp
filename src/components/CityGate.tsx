import { useEffect, useState, type FormEvent } from 'react';

type Status = 'idle' | 'manual' | 'resolving';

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
  const [manualCity, setManualCity] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const cached = initialCity ?? localStorage.getItem('promosapp_city');
    if (!cached) setOpen(true);

    const openHandler = () => setOpen(true);
    window.addEventListener('promosapp:open-city-modal', openHandler);
    return () => window.removeEventListener('promosapp:open-city-modal', openHandler);
  }, [initialCity]);

  function persistCity(city: string, coords?: { lat: number; lon: number }) {
    localStorage.setItem('promosapp_city', city);
    document.cookie = `promosapp_city=${encodeURIComponent(city)}; path=/; max-age=${60 * 60 * 24 * 180}`;
    if (coords) {
      // Se usa para la sección "Más cercanas a ti" (ST_Distance) sin pedir
      // permiso de geolocalización de nuevo en cada visita.
      localStorage.setItem('promosapp_coords', JSON.stringify(coords));
    }
    window.dispatchEvent(new CustomEvent('promosapp:city-changed', { detail: { city } }));
    setOpen(false);
    setStatus('idle');
    // Recarga para que la Home (islands) vuelva a pedir promos de la nueva ciudad.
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
          const res = await fetch(
            `/api/geocode?lat=${pos.coords.latitude}&lon=${pos.coords.longitude}`,
          );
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
        // Rechazó el permiso o falló: input manual obligatorio (flujo 1).
        setStatus('manual');
      },
      { enableHighAccuracy: false, timeout: 8000 },
    );
  }

  function submitManual(e: FormEvent) {
    e.preventDefault();
    const trimmed = manualCity.trim();
    if (trimmed.length < 2) return;
    persistCity(trimmed);
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="city-gate-title"
    >
      <div className="card w-full max-w-sm p-6">
        <h2 id="city-gate-title" className="text-xl font-semibold">
          ¿Dónde estás?
        </h2>
        <p className="mt-1 text-sm text-ink-soft">
          Usamos tu ciudad para mostrarte promociones cerca tuyo.
        </p>

        {status !== 'manual' ? (
          <div className="mt-5 flex flex-col gap-2">
            <button
              onClick={detectLocation}
              disabled={status === 'resolving'}
              className="btn-primary w-full"
            >
              {status === 'resolving' ? 'Buscando tu ubicación…' : 'Usar mi ubicación actual'}
            </button>
            <button onClick={() => setStatus('manual')} className="btn-secondary w-full">
              Escribir mi ciudad
            </button>
          </div>
        ) : (
          <form onSubmit={submitManual} className="mt-5 flex flex-col gap-2">
            {errorMsg && <p className="text-sm text-brand-dark">{errorMsg}</p>}
            <label htmlFor="manual-city" className="sr-only">
              Tu ciudad
            </label>
            <input
              id="manual-city"
              autoFocus
              value={manualCity}
              onChange={(e) => setManualCity(e.target.value)}
              placeholder="Ej: Tandil"
              className="input-field"
            />
            <button type="submit" className="btn-primary w-full">
              Confirmar ciudad
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
