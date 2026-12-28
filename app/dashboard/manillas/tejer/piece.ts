import type { BeadColor, Pattern } from "@/lib/manillas/pattern";

export const SKETCH_GROUP = "De tu cuaderno";
export type Kind = "grupo" | "individual" | "aretes";
export type Piece = {
  id: string;
  group: string;
  name: string;
  theme: string | null;
  kind: Kind;
  pattern: Pattern;
  wristCm: number | null;
};
export type StockBead = BeadColor & { stock: number };
