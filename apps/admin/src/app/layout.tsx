import type { Metadata } from "next";
import { Alfa_Slab_One, Hanken_Grotesk } from "next/font/google";
import Script from "next/script";
import { SCRIPT_TEMA } from "@telar/ui";
import "./globals.css";
import { Proveedores } from "./proveedores";

const alfa = Alfa_Slab_One({ weight: "400", subsets: ["latin"], variable: "--font-alfa", display: "swap" });
const hanken = Hanken_Grotesk({ weight: ["400", "500", "600", "700"], subsets: ["latin"], variable: "--font-hanken", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Panel · Telar Casa Carrillo", template: "%s · Panel" },
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: el script de tema marca data-theme en <html> antes de hidratar.
    <html lang="es-CO" className={`${alfa.variable} ${hanken.variable}`} suppressHydrationWarning>
      <body>
        <Script id="tema" strategy="beforeInteractive">
          {SCRIPT_TEMA}
        </Script>
        <Proveedores>{children}</Proveedores>
      </body>
    </html>
  );
}
