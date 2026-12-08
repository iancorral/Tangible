/** Color desde una variable con canales RGB, para que funcione /opacidad. */
const c = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
module.exports = {
  // En iPhone un "hover" se queda pegado después de tocar (tarjetas que siguen
  // agrandadas). Con esto, hover:* solo aplica en dispositivos con mouse.
  future: { hoverOnlyWhenSupported: true },
  content: [
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  safelist: [
    'float-ambient',
  ],
  theme: {
    extend: {
      // Letras y colores salen de variables (globals.css): el sitio público usa
      // los valores de :root y el panel (.panel) los cambia por los de la
      // maqueta H sin tocar cada componente.
      fontFamily: {
        sans: ['var(--font-ui)'],
        title: ['var(--font-title)'],
      },
      colors: {
        'salon-bg': c('bg'),
        'salon-brown': c('brown'),
        'salon-black': c('black'),
        'salon-lavender': c('lavender'),
        // Rosa polvo, tomado de las mejillas de la ilustración del logo. Es el
        // acento sobre botones café y el tinte de las zonas destacadas.
        'salon-blush': c('blush'),
        // Mostaza apagada SOLO para el estado "Pendiente". 700 cumple AA sobre 50.
        'salon-mustard': {
          50: c('mustard-50'),
          100: c('mustard-100'),
          200: c('mustard-200'),
          400: c('mustard-400'),
          700: c('mustard-700'),
        },
        'salon-olive': c('olive'),
        'salon-terracotta': c('terracotta'),
        'salon-gray': c('gray'),
        'salon-pink': c('pink'),
        'salon-white': c('paper'),
        white: c('paper'),
        // Tokens del panel (maqueta H)
        ink: c('ink'),
        soft: c('soft'),
        paper: c('paper'),
        rose: c('rose'),
        polish: c('polish'),
        petal: c('petal'),
      },
      backgroundImage: {
        "gradient-radial": "radial-gradient(var(--tw-gradient-stops))",
      },
    },
  },
  plugins: [],
}