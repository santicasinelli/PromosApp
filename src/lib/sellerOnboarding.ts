import type { SupabaseClient } from '@supabase/supabase-js';

export interface OnboardingStatus {
  needsDescripcion: boolean;
  needsContactos: boolean;
  needsHorarios: boolean;
  isComplete: boolean;
  progress: number;
}

export async function getOnboardingStatus(
  supabase: SupabaseClient,
  comercioId: string,
): Promise<OnboardingStatus> {
  const [{ data: comercio }, { data: contactos }, { data: horarios }] = await Promise.all([
    supabase
      .from('comercio')
      .select('descripcion, logo_path')
      .eq('id', comercioId)
      .single(),
    supabase
      .from('comercio_contacto')
      .select('id')
      .eq('id_comercio', comercioId),
    supabase
      .from('comercio_horario')
      .select('id')
      .eq('id_comercio', comercioId),
  ]);

  const needsDescripcion = !comercio?.descripcion;
  const needsContactos = !contactos || contactos.length === 0;
  const needsHorarios = !horarios || horarios.length === 0;

  const totalSteps = 3;
  const completedSteps = [needsDescripcion, needsContactos, needsHorarios].filter(x => !x).length;

  return {
    needsDescripcion,
    needsContactos,
    needsHorarios,
    isComplete: completedSteps === totalSteps,
    progress: Math.round((completedSteps / totalSteps) * 100),
  };
}
