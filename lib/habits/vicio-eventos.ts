// Chips de "cómo me sentía" del formulario de detalle de una recaída
// (vicio_eventos.emociones) — "otra" no es un valor propio, es la señal
// de que el cliente debe mostrar el campo de texto libre y mandar ESE
// texto en vez de la palabra "otra".
export const VICIO_EMOCIONES = [
  { value: "ansiedad", label: "Ansiedad" },
  { value: "estres", label: "Estrés" },
  { value: "aburrimiento", label: "Aburrimiento" },
  { value: "cansancio", label: "Cansancio" },
  { value: "tristeza", label: "Tristeza" },
  { value: "social", label: "Social" },
  { value: "antojo", label: "Antojo" },
] as const;
