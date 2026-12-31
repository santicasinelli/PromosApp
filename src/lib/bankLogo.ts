// El catálogo histórico guarda rutas SVG. Respetamos las imágenes personalizadas.
const logos = import.meta.glob<string>('../assets/bancos/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});

export function bankLogo(image: string) {
  const slug = image?.match(/^\/bancos\/([a-z0-9-]+)\.svg$/)?.[1];
  return slug ? logos[`../assets/bancos/${slug}.webp`] ?? image : image;
}
