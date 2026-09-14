async function getCategories(supabase) {
  const { data, error } = await supabase.from("categoria").select("id, nombre").order("nombre");
  if (error) throw error;
  return data ?? [];
}
function mapEmbeddedPromo(row) {
  const images = [...row.promo_imagen ?? []].sort((a, b) => a.orden - b.orden);
  const publicacion = row.promo_publicacion?.[0];
  return {
    id: row.id,
    title: row.nombre,
    image_url: images[0]?.path ?? null,
    original_price: null,
    promo_price: row.precio,
    is_gold: !!(publicacion?.destacar && publicacion?.publicar_instagram),
    seller: {
      id: row.comercio.id,
      business_name: row.comercio.nombre,
      city: row.comercio.direccion?.ciudad?.nombre ?? ""
    }
  };
}
async function getHomeSections(supabase, opts) {
  const { city, lat, lon } = opts;
  const { data, error } = await supabase.rpc("listar_promos_home", {
    p_ciudad: city,
    p_lat: lat ?? null,
    p_lon: lon ?? null,
    p_radius_m: 5e3,
    p_limite: 24
  });
  if (error) throw error;
  const rows = data ?? [];
  const bySection = (section) => rows.filter((r) => r.section === section).map(({ section: _s, ...rest }) => rest);
  return {
    exclusive: bySection("exclusive"),
    featured: bySection("featured"),
    nearby: bySection("nearby"),
    all: bySection("all")
  };
}

export { getHomeSections as a, getCategories as g, mapEmbeddedPromo as m };
