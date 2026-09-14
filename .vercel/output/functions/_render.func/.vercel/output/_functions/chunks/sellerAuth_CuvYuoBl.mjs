async function getOwnSeller(supabase, userId) {
  const { data: comercio, error: comercioError } = await supabase.from("comercio").select("id, id_vendedor, nombre, online, direccion:direccion ( ciudad:ciudad ( nombre ) )").eq("id_vendedor", userId).order("fecha_creacion", { ascending: true }).limit(1).maybeSingle();
  if (comercioError) throw comercioError;
  if (!comercio) return null;
  const { data: subs, error: subsError } = await supabase.from("suscripcion").select("fin, estado, plan:plan!inner ( tipo )").eq("id_vendedor", userId).eq("estado", "ACTIVE").eq("plan.tipo", "PRO").order("inicio", { ascending: false }).limit(1);
  if (subsError) throw subsError;
  const activeSub = (subs ?? []).find((s) => s.fin == null || new Date(s.fin) > /* @__PURE__ */ new Date());
  const direccion = comercio.direccion;
  const city = direccion?.ciudad?.nombre ?? null;
  return {
    id: comercio.id,
    owner_id: comercio.id_vendedor,
    business_name: comercio.nombre,
    city,
    online: comercio.online,
    is_pro: !!activeSub,
    pro_active_until: activeSub?.fin ?? null
  };
}

export { getOwnSeller as g };
