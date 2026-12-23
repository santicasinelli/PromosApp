import { z } from 'zod';
export const dinero = z
  .number()
  .finite()
  .min(0)
  .max(999999999)
  .refine((n) => Math.abs(Math.round(n * 100) - n * 100) < 0.0001);
const fecha = z.union([z.literal(''), z.string().date()]);
const cantidad = z.number().int().min(0).max(10000000);
export const producto = z.object({
  nombre: z.string().trim().max(150),
  foto: z
    .string()
    .max(1200)
    .regex(/^https?:\/\/|^$/),
  antes: dinero,
  precio: dinero,
  descripcion: z.string().max(600),
  disponible: z.boolean(),
});
export const campania = z.object({
  video: z.string().url().startsWith('https://').max(1200).optional(),
  modo: z.enum(['general', 'producto', 'varios']),
  productos: z.array(producto).max(100),
  pro: z.boolean(),
  canjeable: z.boolean().optional(),
  fuente: z.string().url().startsWith('https://').max(1200).optional(),
  origen: z.string().uuid().optional(),
  tipo: z.enum(['porcentaje', 'pesos', 'cantidad']),
  valor: dinero,
  lleva: cantidad,
  paga: cantidad,
  minimo: dinero,
  tope: dinero,
  acumulado: dinero,
  usos: cantidad,
  cupo: cantidad,
  periodo: z.enum(['day', 'week', 'month']),
  inicio: fecha,
  fin: fecha,
  disponible: z.boolean(),
  condiciones: z.string().max(1000),
  incluidos: z.string().max(500),
  excluidos: z.string().max(500),
  sucursales: z.array(z.string().uuid()).max(100),
  combinable: z.boolean(),
});
export type Campania = z.infer<typeof campania>;
export const inicial: Campania = {
  modo: 'general',
  productos: [],
  pro: false,
  canjeable: false,
  tipo: 'porcentaje',
  valor: 0,
  lleva: 2,
  paga: 1,
  minimo: 0,
  tope: 0,
  acumulado: 0,
  usos: 0,
  cupo: 0,
  periodo: 'month',
  inicio: '',
  fin: '',
  disponible: true,
  condiciones: '',
  incluidos: '',
  excluidos: '',
  sucursales: [],
  combinable: false,
};
export const nuevoProducto = { nombre: '', foto: '', antes: 0, precio: 0, descripcion: '', disponible: true };
export function validar(r: Campania) {
  if (r.pro) return 'Promos Pro está desactivada';
  if ((r.modo === 'general' && r.productos.length) || (r.modo === 'producto' && r.productos.length !== 1))
    return 'Revisá la modalidad';
  if (r.productos.length && r.disponible && !r.productos.some((p) => p.disponible))
    return 'No quedan productos disponibles';
  if (r.inicio && r.fin && r.inicio > r.fin) return 'Revisá las fechas';
  if (
    r.modo !== 'general' &&
    (!r.productos.length || r.productos.some((p) => !p.nombre || !p.foto || !p.antes || p.precio >= p.antes))
  )
    return 'Completá fotos, nombres y precios';
  if (
    r.tipo === 'cantidad'
      ? r.paga < 1 || r.lleva <= r.paga
      : (r.tipo === 'porcentaje' && r.valor > 100) || (r.canjeable && !r.valor)
  )
    return 'Revisá el descuento';
  if (r.canjeable && (!r.inicio || !r.fin || !r.condiciones.trim()))
    return 'Completá vigencia y condiciones de canje';
  return '';
}
export function calcular(antes: number, campo: string, n: number) {
  const base = Math.round(antes * 100);
  const ahorro =
    campo === 'porcentaje'
      ? Math.round((base * n) / 100)
      : campo === 'ahorro'
        ? Math.round(n * 100)
        : base - Math.round(n * 100);
  return {
    precio: (base - ahorro) / 100,
    ahorro: ahorro / 100,
    porcentaje: base ? Math.round((10000 * ahorro) / base) / 100 : 0,
  };
}
export const ars = (n: number) =>
  new Intl.NumberFormat('es-AR', { currency: 'ARS', style: 'currency', minimumFractionDigits: 0 }).format(n);
export const diaAR = (date = new Date()) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' }).format(date);
export const medios = [
  'Cuenta DNI',
  'Banco Provincia',
  'Mercado Pago',
  'MODO',
  'Banco Nación',
  'Santander',
  'Galicia',
  'BBVA',
];
export const banco = z
  .object({
    proveedor: z.string().trim().min(2).max(90),
    medio: z.string().trim().min(2).max(120),
    porcentaje: z.number().positive().max(100),
    tope: dinero,
    minimo: dinero,
    dias: z.array(z.number().int().min(1).max(7)).nonempty(),
    inicio: z.string().date(),
    fin: z.string().date(),
    categoria: z.string().min(2),
    condiciones: z.string().min(5).max(1200),
    fuente: z.string().url().startsWith('https://'),
    comercio: z.string().uuid().optional(),
    sucursal: z.string().uuid().optional(),
    promo: z.string().uuid().optional(),
    compatible: z.boolean(),
    tipo: z.enum(['caja', 'reintegro']),
  })
  .refine((x) => x.inicio <= x.fin);
export type Banco = z.infer<typeof banco>;
export function combinar(
  original: number,
  precio: number,
  promo: string,
  comercio: string,
  acepta: boolean,
  beneficios: Banco[],
  preferidos: string[],
  dia = diaAR(),
  sucursal?: string,
) {
  const semana = new Date(dia + 'T12:00Z').getUTCDay() || 7;
  return beneficios
    .filter(
      (b) =>
        acepta &&
        b.compatible &&
        b.comercio === comercio &&
        b.promo === promo &&
        b.sucursal === sucursal &&
        preferidos.includes(b.medio) &&
        b.inicio <= dia &&
        b.fin >= dia &&
        b.dias.includes(semana) &&
        precio >= b.minimo &&
        original >= precio &&
        precio > 0,
    )
    .map((b) => {
      const adicional =
        Math.min(Math.round(precio * b.porcentaje), Math.round((b.tope || precio) * 100)) / 100;
      const efectivo = Math.round((precio - adicional) * 100) / 100;
      return {
        b,
        adicional,
        caja: b.tipo === 'caja' ? efectivo : precio,
        efectivo,
        ahorro: Math.round((original - efectivo) * 100) / 100,
      };
    })
    .sort((a, b) => a.efectivo - b.efectivo)[0];
}
export const preferencias = z.object({
  medios: z.array(z.string().max(120)).max(50),
  tipos: z.array(z.enum(['favoritos', 'vencen', 'pro', 'bancos', 'productos', 'resumen', 'cercanas'])),
  categorias: z.string().max(300),
  productos: z.string().max(300),
  radio: z.number().min(0).max(100),
  hora: z.number().int().min(0).max(23),
  frecuencia: z.enum(['diaria', 'semanal', 'nunca']),
  ciudad: z.string().max(120),
  lat: z.number().min(-90).max(90).optional(),
  lon: z.number().min(-180).max(180).optional(),
});
export const ajustesBase: z.infer<typeof preferencias> = {
  medios: [],
  tipos: [],
  categorias: '',
  productos: '',
  radio: 5,
  hora: 10,
  frecuencia: 'nunca',
  ciudad: '',
};
