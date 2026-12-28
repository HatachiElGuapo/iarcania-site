import localFont from "next/font/local";

// Letras de Manillas (tienda y taller). Locales porque el build de Docker no
// tiene acceso a Google Fonts.
const marcellus = localFont({
  src: "../../app/fonts/marcellus/marcellus-latin-400-normal.woff2",
  weight: "400",
  variable: "--font-marcellus",
});
const figtree = localFont({
  src: "../../app/fonts/figtree/figtree-latin-wght-normal.woff2",
  weight: "300 900",
  variable: "--font-figtree",
});

export const manillasFonts = `${marcellus.variable} ${figtree.variable}`;
