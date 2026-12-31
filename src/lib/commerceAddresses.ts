/**
 * Direcciones de un comercio. La relación vive en `comercio_direccion`:
 * un comercio puede tener varias direcciones y cada una pertenece a un solo
 * comercio. Las promos cuelgan del comercio, no de la dirección.
 */
export interface SellerAddress {
  id: string;
  calle: string;
  nro: string | null;
  codigo_postal?: string | null;
  ciudad: string;
  ciudad_id?: string | null;
  es_principal?: boolean;
  orden?: number;
}

/** Fila de `comercio_direccion` embebida con `direccion` y `ciudad` (PostgREST). */
export interface ComercioDireccionRow {
  es_principal?: boolean | null;
  orden?: number | null;
  direccion?: {
    id?: string | null;
    calle?: string | null;
    nro?: string | null;
    codigo_postal?: string | null;
    ciudad?: { id?: string | null; nombre?: string | null } | null;
  } | null;
}

/** Columnas a pedir en un embed de PostgREST para direcciones de un comercio. */
export const COMERCIO_DIRECCIONES_SELECT =
  'es_principal, orden, direccion:direccion ( id, calle, nro, codigo_postal, ciudad:ciudad ( id, nombre ) )';

export function mapComercioDirecciones(
  rows: ComercioDireccionRow[] | null | undefined,
): SellerAddress[] {
  return (rows ?? [])
    .flatMap((row) => {
      const dir = row.direccion;
      if (!dir?.id) return [];
      const ciudad = (dir.ciudad?.nombre ?? '').trim();
      return [
        {
          id: dir.id,
          calle: (dir.calle ?? '').trim(),
          nro: dir.nro ?? null,
          codigo_postal: dir.codigo_postal ?? null,
          ciudad,
          ciudad_id: dir.ciudad?.id ?? null,
          es_principal: !!row.es_principal,
          orden: row.orden ?? 0,
        } satisfies SellerAddress,
      ];
    })
    .sort(
      (a, b) =>
        Number(!!b.es_principal) - Number(!!a.es_principal) ||
        (a.orden ?? 0) - (b.orden ?? 0) ||
        a.calle.localeCompare(b.calle),
    );
}

/** "Av. Colón 1150" (sin ciudad). */
export function addressLine(address: Pick<SellerAddress, 'calle' | 'nro'>): string {
  return `${address.calle ?? ''} ${address.nro ?? ''}`.trim();
}

/** "Tandil, Av. Colón 1150". */
export function fullAddress(
  address: Pick<SellerAddress, 'ciudad' | 'calle' | 'nro'>,
): string {
  const line = addressLine(address);
  return [address.ciudad, line].filter(Boolean).join(', ');
}

type SellerLike = {
  addresses?: SellerAddress[] | null;
  /** Dirección más cercana al usuario (la calcula la base si hay coordenadas). */
  nearest_address?: SellerAddress | null;
  address?: string | null;
  city?: string | null;
};

/** Cantidad total de ubicaciones (direcciones) del comercio. */
export function sellerLocationsCount(seller: SellerLike | null | undefined): number {
  if (!seller) return 0;
  const total = seller.addresses?.length ?? 0;
  if (total > 0) return total;
  if (seller.nearest_address) return 1;
  return (seller.address ?? '').trim() || (seller.city ?? '').trim() ? 1 : 0;
}

/** "+1 ubicación" / "+2 ubicaciones" para indicar las direcciones extra. */
export function extraLocationsLabel(count: number): string | null {
  const extra = Math.max(0, count - 1);
  if (extra === 0) return null;
  return extra === 1 ? '+1 ubicación' : `+${extra} ubicaciones`;
}

/** Dirección más cercana al usuario; si no hay coordenadas, la principal. */
export function nearestSellerAddress(seller: SellerLike | null | undefined): SellerAddress | null {
  if (!seller) return null;
  if (seller.nearest_address) return seller.nearest_address;
  return seller.addresses?.[0] ?? null;
}

/** Texto de la ubicación más cercana (o la principal como respaldo). */
export function nearestSellerLocationLabel(seller: SellerLike | null | undefined): string | null {
  const nearest = nearestSellerAddress(seller);
  if (nearest) return fullAddress(nearest);
  const city = (seller?.city ?? '').trim();
  const address = (seller?.address ?? '').trim();
  return [city, address].filter(Boolean).join(', ') || null;
}

/**
 * Todas las direcciones listas para mostrar. Si el seller viene de un RPC
 * viejo sin `addresses`, cae a `address`/`city`.
 */
export function sellerAddressLabels(seller: SellerLike | null | undefined): string[] {
  if (!seller) return [];
  if (seller.addresses && seller.addresses.length > 0) {
    return seller.addresses.map(fullAddress).filter(Boolean);
  }
  const address = (seller.address ?? '').trim();
  const city = (seller.city ?? '').trim();
  const fallback = [city, address].filter(Boolean).join(', ');
  return fallback ? [fallback] : [];
}

/** Ciudades únicas donde tiene dirección el comercio (para listados livianos). */
export function sellerCities(seller: SellerLike | null | undefined): string[] {
  if (!seller) return [];
  const cities = (seller.addresses ?? []).map((a) => a.ciudad.trim()).filter(Boolean);
  if (cities.length > 0) return [...new Set(cities)];
  const city = (seller.city ?? '').trim();
  if (city) return [city];
  const address = (seller.address ?? '').trim();
  return address ? [address] : [];
}
