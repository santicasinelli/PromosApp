export interface ToWebpOptions {
  maxSize: number;
  quality: number;
}

async function decodeImage(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      // algunos formatos o browsers fallan; seguimos con la ruta clásica
    }
  }
  return await new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('No se pudo leer la imagen.'));
    };
    img.src = url;
  });
}

async function toCanvasWebp(
  source: ImageBitmap | HTMLImageElement,
  options: ToWebpOptions,
): Promise<Blob> {
  const { width, height } = source;
  const divisor = Math.max(width, height) / options.maxSize;
  const scale = divisor > 1 ? 1 / divisor : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas no disponible.');
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('No se pudo codificar la imagen.'))),
      'image/webp',
      options.quality,
    );
  });
}

async function convertWithCanvas(file: File, options: ToWebpOptions): Promise<Blob> {
  const source = await decodeImage(file);
  try {
    return await toCanvasWebp(source, options);
  } finally {
    if ('close' in source) source.close();
  }
}

export async function toWebpBlob(file: File, options: ToWebpOptions): Promise<Blob> {
  try {
    const blob = await convertWithCanvas(file, options);
    if (blob.type === 'image/webp' && blob.size > 0) return blob;
  } catch {
    // si algo falla (browser viejos sin webp, SVG, etc.) seguimos con el original
  }
  return file;
}