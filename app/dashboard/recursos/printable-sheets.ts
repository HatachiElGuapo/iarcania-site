// Hojas de papel que se imprimen para usar fuera de la app (en la calle,
// en la nevera) — los PDF viven en public/hojas/, servidos tal cual por
// Next.js. Para agregar una nueva, sumar un objeto acá y el archivo en
// esa carpeta.
export type PrintableSheet = {
  id: string;
  nombre: string;
  descripcion: string;
  archivo: string; // nombre del PDF en public/hojas/
};

export const PRINTABLE_SHEETS: PrintableSheet[] = [
  {
    id: "trabajo-del-dia",
    nombre: "Trabajo del día",
    descripcion: "Hoja de bolsillo para contar visitas, preguntas, ofertas del día y el ingreso.",
    archivo: "trabajo-del-dia.pdf",
  },
  {
    id: "contactos-negocios-5",
    nombre: "Contactos a negocios (5 por día)",
    descripcion: "Planilla semanal para anotar los 5 negocios diarios: resultado, auditoría y próximo paso.",
    archivo: "contactos-negocios-5-por-dia.pdf",
  },
  {
    id: "semana-casa-cocina-contactos",
    nombre: "Semana de casa, cocina y contactos",
    descripcion: "Quehaceres del hogar, quién cocinó/lavó la loza y hasta 10 contactos diarios, en un solo PDF.",
    archivo: "hojas-semana-casa-cocina-contactos.pdf",
  },
];
