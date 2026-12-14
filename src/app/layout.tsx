import type { Metadata, Viewport } from "next";
import { DM_Serif_Display, Outfit } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

// Sustitutos libres de las fuentes del diseño de referencia (con licencia propia).
const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
});

const serif = DM_Serif_Display({
  variable: "--font-serif-display",
  subsets: ["latin"],
  weight: "400",
});

export const metadata: Metadata = {
  title: "Premios",
  description: "Vota en cada categoría y descubre a los ganadores en la gala.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#0a1011",
  colorScheme: "dark",
  // Para que la barra de abajo respete la zona del gesto de inicio del iPhone.
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" className={`${outfit.variable} ${serif.variable} h-full`}>
      <body className="flex min-h-full flex-col">
        {children}
        <Toaster
          theme="dark"
          position="bottom-center"
          // En el móvil, por encima de la barra de secciones.
          mobileOffset={{ bottom: "calc(76px + env(safe-area-inset-bottom))" }}
          toastOptions={{
            style: {
              fontFamily: "var(--font-sans)",
              borderRadius: "8px",
              fontSize: "15px",
              background: "#1f2425",
              border: "1px solid #283f43",
              color: "#ffffff",
            },
          }}
        />
      </body>
    </html>
  );
}
