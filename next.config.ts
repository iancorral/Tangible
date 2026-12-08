import type { NextConfig } from "next";

// 'unsafe-eval' solo lo pide `next dev` (recarga en caliente); el build no.
// 'unsafe-inline' sigue en scripts hasta pasar a nonce (ver CLAUDE.md).
const isDev = process.env.NODE_ENV !== "production";
const scriptSrc = ["'self'", "'unsafe-inline'", ...(isDev ? ["'unsafe-eval'"] : [])].join(" ");

// Páginas privadas: que ningún buscador las guarde.
const NOINDEX = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];

const nextConfig: NextConfig = {
  // El botón flotante de Next (solo en `next dev`) tapaba la cuenta en la
  // barra lateral y salía en cada captura. Producción nunca lo muestra.
  devIndicators: false,
  // Solo en desarrollo: permite abrir `npm run dev` desde el celular en la
  // misma red Wi-Fi (http://192.168.x.x:3000). No afecta producción.
  allowedDevOrigins: ["192.168.*.*", "*.localhost"],
  async headers() {
    return [
      {
        // A loyalty card is personal and identified by a cookie. A shared or
        // proxy cache holding one client's card and serving it to the next
        // person on the salon wifi is exactly the bug nobody notices in dev.
        source: "/rewards",
        headers: [{ key: "Cache-Control", value: "no-store, must-revalidate" }],
      },
      { source: "/admin/:path*", headers: NOINDEX },
      { source: "/admin", headers: NOINDEX },
      { source: "/login", headers: NOINDEX },
      { source: "/cambiar-contrasena", headers: NOINDEX },
      { source: "/rewards/:path*", headers: NOINDEX },
      { source: "/rewards", headers: NOINDEX },
      // En el subdominio del panel todo es privado.
      { source: "/:path*", has: [{ type: "host", value: "admin\\..*" }], headers: NOINDEX },
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              `script-src ${scriptSrc}`,
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: blob:",
              "font-src 'self'",
              "connect-src 'self'",
              "frame-ancestors 'none'",
              "object-src 'none'",
              "base-uri 'self'",
              "form-action 'self'",
            ].join("; "),
          },
        ],
      },
    ];
  },
};

export default nextConfig;