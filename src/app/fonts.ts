import { Poppins } from "next/font/google";

// Letra del panel (maqueta H). Se declara en el layout raíz para que también la
// tomen las ventanas que se abren fuera del panel (portales); solo se descarga
// donde se usa, por eso sin precarga: el sitio público no la pide.
export const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
  preload: false,
  variable: "--font-poppins",
});
