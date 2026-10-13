import type { APIRoute } from 'astro';
import { getSupabaseServiceClient } from '../../../lib/supabaseServer';

const respond = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

/**
 * Cancela la suscripción PRO activa del vendedor autenticado. El vendedor no
 * puede modificar su plan directamente (RLS), así que se hace con el cliente
 * Service Role, filtrando siempre por su propio `id_vendedor`.
 */
export const POST: APIRoute = async ({ locals }) => {
  const user = locals.user;
  if (!user) return respond(401, { error: 'No autenticado.' });

  const admin = getSupabaseServiceClient();

  const { data: proPlan, error: planError } = await admin
    .from('plan')
    .select('id')
    .eq('tipo', 'PRO')
    .maybeSingle();
  if (planError) return respond(500, { error: planError.message });
  if (!proPlan) return respond(500, { error: 'Plan Pro no disponible.' });

  const { error } = await admin
    .from('suscripcion')
    .update({ estado: 'CANCELLED' })
    .eq('id_vendedor', user.id)
    .eq('id_plan', proPlan.id)
    .eq('estado', 'ACTIVE');
  if (error) return respond(500, { error: error.message });

  return respond(200, { ok: true });
};
