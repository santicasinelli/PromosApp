import type { APIRoute } from 'astro';
import { NO_CACHE_HEADERS } from '../../../lib/cache';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...NO_CACHE_HEADERS },
  });

export const POST: APIRoute = async ({ locals, request }) => {
  if (!locals.user) return json({ error: 'No autenticado' }, 401);

  const { comercioId } = await request.json();
  if (!comercioId) return json({ error: 'Falta comercioId' }, 400);

  // Verificar que el comercio pertenece al usuario
  const { data: comercio, error: comercioError } = await locals.supabase
    .from('comercio')
    .select('id, id_vendedor')
    .eq('id', comercioId)
    .eq('id_vendedor', locals.user.id)
    .single();

  if (comercioError || !comercio) {
    return json({ error: 'Comercio no encontrado o no autorizado' }, 404);
  }

  // Buscar el plan PRO
  const { data: proPlan, error: planError } = await locals.supabase
    .from('plan')
    .select('id')
    .eq('tipo', 'PRO')
    .single();

  if (planError || !proPlan) {
    return json({ error: 'Plan Pro no disponible' }, 500);
  }

  // Verificar si ya tiene una suscripción activa
  const { data: existingSub } = await locals.supabase
    .from('suscripcion')
    .select('id')
    .eq('id_vendedor', comercio.id_vendedor)
    .eq('estado', 'ACTIVE')
    .maybeSingle();

  if (existingSub) {
    return json({ error: 'Ya tenés un plan activo' }, 400);
  }

  // Crear nueva suscripción PRO (por ahora sin pasarela de pago)
  const { error: subError } = await locals.supabase
    .from('suscripcion')
    .insert({
      id_vendedor: comercio.id_vendedor,
      id_plan: proPlan.id,
      estado: 'ACTIVE',
      inicio: new Date().toISOString(),
      fin: null, // sin fecha de fin hasta que se implemente pago
    });

  if (subError) {
    return json({ error: subError.message }, 500);
  }

  return json({ success: true });
};
