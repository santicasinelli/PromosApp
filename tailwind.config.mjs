import defaultTheme from 'tailwindcss/defaultTheme.js';

/**
 * Escala fluida para el tramo de móviles chicos.
 *
 * Entre 320px (móvil S) y 430px (móvil L) las medidas crecen de forma lineal
 * con el ancho de pantalla; a partir de 430px quedan igual que el diseño
 * original. El tramo `sm:` (640px+) no cambia.
 *
 * El espaciado usa la variable `--u` (definida en `src/styles/global.css`),
 * así que todas las utilidades de Tailwind basadas en spacing (w, h, p, m,
 * gap, top, inset, etc.) escalan juntas sin tocar cada componente.
 */
const spacing = {};
for (const key of Object.keys(defaultTheme.spacing)) {
  if (key === 'px') {
    spacing.px = '1px';
  } else if (key === '0') {
    spacing[key] = '0px';
  } else {
    spacing[key] = `calc(var(--u) * ${key})`;
  }
}

/** Interpola un tamaño en `rem` entre un factor mínimo (320px) y 1 (430px). */
function fluidRem(rem, minFactor) {
  const maxPx = rem * 16;
  const minPx = maxPx * minFactor;
  const slope = (maxPx - minPx) / 110; // px de tamaño por px de viewport
  const vw = (slope * 100).toFixed(4);
  const offset = ((minPx - slope * 320) / 16).toFixed(4);
  return `clamp(${(minPx / 16).toFixed(4)}rem, calc(${vw}vw + ${offset}rem), ${rem.toFixed(4)}rem)`;
}

// Los textos acompañan la reducción del resto de la UI, pero con menos
// agresividad en los tamaños chicos para no perder legibilidad.
const FONT_FACTORS = {
  xs: 0.94,
  sm: 0.93,
  base: 0.94,
  lg: 0.9,
  xl: 0.88,
  '2xl': 0.86,
  '3xl': 0.84,
  '4xl': 0.82,
  '5xl': 0.82,
  '6xl': 0.82,
  '7xl': 0.82,
  '8xl': 0.82,
  '9xl': 0.82,
};

const fontSize = {};
for (const [key, [rem, options]] of Object.entries(defaultTheme.fontSize)) {
  const size = parseFloat(rem);
  const factor = FONT_FACTORS[key] ?? 0.88;
  const lineHeight = options?.lineHeight;
  const fluidLineHeight =
    typeof lineHeight === 'string' && lineHeight.endsWith('rem')
      ? fluidRem(parseFloat(lineHeight), factor)
      : lineHeight;
  fontSize[key] = [fluidRem(size, factor), { ...options, lineHeight: fluidLineHeight }];
}

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{astro,html,js,jsx,ts,tsx,md,mdx}'],
  theme: {
    extend: {
      spacing,
      fontSize,
      colors: {
        // Paleta PromosApp: rojo de marca (header obligatorio), tinta casi-negra,
        // fondo cálido neutro, mostaza como acento de "oferta" y verde para estados
        // de vendedor/verificado. Nada de terracota #D97757 ni negro puro.
        brand: {
          DEFAULT: '#EF1619', // rojo de marca
          dark: '#C41214',
          light: '#FBD5D6',
        },
        ink: {
          DEFAULT: '#231F1A',
          soft: '#5B564E',
        },
        sand: {
          50: 'rgba(35, 31, 26, 0.03)',
          DEFAULT: 'rgba(35, 31, 26, 0.04)',
          100: '#FFFFFF',
          200: 'rgba(35, 31, 26, 0.08)',
          300: 'rgba(35, 31, 26, 0.16)',
        },
        mustard: {
          DEFAULT: '#E8A93B',
          dark: '#C68824',
        },
        // Amarillo de acento (enlaces sobre fondo oscuro). El badge de oferta
        // usa el rojo de marca (`brand`) con texto blanco.
        offer: {
          DEFAULT: '#FFDE59',
        },
        moss: {
          DEFAULT: '#3C6E52',
          light: '#E4EEE7',
        },
      },
      fontFamily: {
        display: ['"Google Sans Flex"', 'sans-serif'],
        body: ['"Google Sans Flex"', 'sans-serif'],
      },
      borderRadius: {
        card: '14px',
      },
      keyframes: {
        // El gradiente del título de Plan Pro: el fondo se desplaza de celeste a
        // azul y vuelve, sin mover la caja del texto.
        'gradiente-movido': {
          '0%, 100%': { backgroundPosition: '0% 50%' },
          '50%': { backgroundPosition: '100% 50%' },
        },
      },
      animation: {
        // 12s: lo bastante lento para que se lea como brillo, no como efecto.
        'gradiente-movido': 'gradiente-movido 12s ease-in-out infinite',
      },
      boxShadow: {
        card: '0 1px 2px rgba(35,31,26,0.06), 0 6px 16px -8px rgba(35,31,26,0.12)',
      },
    },
  },
  plugins: [require('@tailwindcss/forms')],
};
