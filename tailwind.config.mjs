/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{astro,html,js,jsx,ts,tsx,md,mdx}'],
  theme: {
    extend: {
      colors: {
        cloud: '#f7f7f8', blush: '#ffe5e1', action: '#bf231f', muted: '#565e6e',
        promos: '#e53935', coral: '#ff6b5e', success: '#137248', warning: '#875000', error: '#a51e26',
        brand: {
          DEFAULT: '#bf231f',
          dark: '#a51e26',
          light: '#ffe5e1',
        },
        ink: {
          DEFAULT: '#1b2333',
          soft: '#565e6e',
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
        display: ['"Plus Jakarta Sans Variable"', 'sans-serif'],
        body: ['"Plus Jakarta Sans Variable"', 'sans-serif'],
      },
      borderRadius: {
        card: '24px',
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
