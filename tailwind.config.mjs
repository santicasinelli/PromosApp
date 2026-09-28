/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{astro,html,js,jsx,ts,tsx,md,mdx}'],
  theme: {
    extend: {
      colors: {
        // Paleta PromosApp: rojo de marca (header obligatorio), tinta casi-negra,
        // fondo cálido neutro, mostaza como acento de "oferta" y verde para estados
        // de vendedor/verificado. Nada de terracota #D97757 ni negro puro.
        brand: {
          DEFAULT: '#D6293B', // rojo header
          dark: '#A81F2E',
          light: '#F3D6D9',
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
        // Amarillo del badge de oferta ("2x1", "20% OFF"): mucho más claro que
        // `mustard`, que se reserva para descuentos y acentos de checkout.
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
      boxShadow: {
        card: '0 1px 2px rgba(35,31,26,0.06), 0 6px 16px -8px rgba(35,31,26,0.12)',
      },
    },
  },
  plugins: [require('@tailwindcss/forms')],
};
