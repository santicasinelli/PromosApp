export async function api(accion: string, body: unknown = {}) {
  const response = await fetch('/api/plataforma/' + accion, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const x = await response.json();
  if (!response.ok) throw Error(x.error || 'No pudimos completar la operación');
  return x;
}
