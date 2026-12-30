import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Los pasos requeridos del onboarding, en el mismo orden que el wizard de
 * `/seller/onboarding`. El progreso es `completados / steps.length`. El paso
 * final de "Promos bancarias" es opcional y no cuenta para este progreso.
 */
export const ONBOARDING_STEP_KEYS = [
  'nombre',
  'ubicacion',
  'logo',
  'descripcion',
  'horarios',
  'contactos',
] as const;

export type OnboardingStepKey = (typeof ONBOARDING_STEP_KEYS)[number];

export interface OnboardingStep {
  key: OnboardingStepKey;
  label: string;
  done: boolean;
}

export interface OnboardingStatus {
  steps: OnboardingStep[];
  total: number;
  completed: number;
  isComplete: boolean;
  progress: number;
}

const STEP_LABELS: Record<OnboardingStepKey, string> = {
  nombre: 'el nombre',
  ubicacion: 'la dirección',
  logo: 'el logo y el banner',
  descripcion: 'la descripción',
  horarios: 'los horarios',
  contactos: 'un contacto',
};

export async function getOnboardingStatus(
  supabase: SupabaseClient,
  comercioId: string,
): Promise<OnboardingStatus> {
  const [comercioRes, horariosRes, contactosRes] = await Promise.all([
    supabase
      .from('comercio')
      .select('nombre, descripcion, logo_path, banner_path, online, direcciones:comercio_direccion ( direccion:direccion ( id_ciudad, calle ) )')
      .eq('id', comercioId)
      .maybeSingle(),
    supabase.from('comercio_horario').select('id').eq('id_comercio', comercioId),
    supabase.from('comercio_contacto').select('id').eq('id_comercio', comercioId),
  ]);

  const comercio = comercioRes.data as any;
  const direcciones = Array.isArray(comercio?.direcciones)
    ? comercio.direcciones.map((row: any) => row.direccion).filter(Boolean)
    : [];

  // Un comercio online no tiene dirección ni horarios de local que completar:
  // no lo dejamos nunca en 100% por datos que no aplican.
  const ubicacionDone = comercio?.online
    ? true
    : direcciones.some(
        (dir: any) => !!dir?.id_ciudad && !!String(dir?.calle ?? '').trim(),
      );

  const done: Record<OnboardingStepKey, boolean> = {
    nombre: !!String(comercio?.nombre ?? '').trim(),
    ubicacion: ubicacionDone,
    logo: Boolean(
      String(comercio?.logo_path ?? '').trim() &&
        String(comercio?.banner_path ?? '').trim(),
    ),
    descripcion: !!String(comercio?.descripcion ?? '').trim(),
    horarios: comercio?.online ? true : (horariosRes.data?.length ?? 0) > 0,
    contactos: (contactosRes.data?.length ?? 0) > 0,
  };

  const steps: OnboardingStep[] = ONBOARDING_STEP_KEYS.map((key) => ({
    key,
    label: STEP_LABELS[key],
    done: done[key],
  }));

  const completed = steps.filter((s) => s.done).length;

  return {
    steps,
    total: steps.length,
    completed,
    isComplete: completed === steps.length,
    progress: Math.round((completed / steps.length) * 100),
  };
}
