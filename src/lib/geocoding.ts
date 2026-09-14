/**
 * Resuelve una ciudad a partir de lat/lon. Usa Nominatim (OpenStreetMap) por
 * default para no depender de una API key en desarrollo. En producción se
 * recomienda cambiar a Google Geocoding API o Mapbox por límites de uso de
 * Nominatim (1 req/seg, requiere User-Agent propio).
 */
export async function resolveCityFromCoords(lat: number, lon: number): Promise<string | null> {
  const base = import.meta.env.GEOCODING_PROVIDER_URL || 'https://nominatim.openstreetmap.org/reverse';
  const url = `${base}?lat=${lat}&lon=${lon}&format=jsonv2`;

  const res = await fetch(url, {
    headers: { 'User-Agent': 'PromosApp/1.0 (contacto: promosappcontact@gmail.com)' },
  });
  if (!res.ok) return null;

  const data = await res.json();
  const address = data?.address ?? {};
  return address.city || address.town || address.village || address.municipality || null;
}
