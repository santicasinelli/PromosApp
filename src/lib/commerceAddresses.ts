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
  address?: string | null;
  city?: string | null;
};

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
