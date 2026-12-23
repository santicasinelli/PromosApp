// El regreso desde Auth conserva la ruta interna, nunca el fragmento de un QR.
export function retorno(url: URL): string {
  const valor = url.searchParams.get('redirect');
  if (!valor?.startsWith('/')) return '/';
  try {
    const destino = new URL(valor, url.origin);
    if (destino.origin !== url.origin || destino.pathname.startsWith('//')) return '/';
    return destino.pathname + destino.search;
  } catch {
    return '/';
  }
}
