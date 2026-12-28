export interface BankPromoData {
  id: string;
  titulo: string;
  condiciones: string;
  banco: {
    id: string;
    nombre: string;
    imagen: string;
  };
}

/** Columnas de `promo_bancaria` con el banco embebido para el perfil. */
export const BANK_PROMO_SELECT = 'id, titulo, condiciones, banco:banco ( id, nombre, imagen )';

/** Normaliza las filas de PostgREST a la forma que consume BankPromos. */
export function mapBankPromoRows(rows: any[] | null | undefined): BankPromoData[] {
  return (rows ?? []).flatMap((row: any) => {
    const banco = row?.banco;
    if (!banco) return [];
    return [
      {
        id: row.id as string,
        titulo: row.titulo as string,
        condiciones: row.condiciones as string,
        banco: {
          id: banco.id as string,
          nombre: banco.nombre as string,
          imagen: banco.imagen as string,
        },
      },
    ];
  });
}
