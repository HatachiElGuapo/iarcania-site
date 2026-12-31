"use client";

import { WRIST_SIZES, type BeadColor, type Pattern, type PriceRule } from "@/lib/manillas/pattern";

export type Seller = { id: string; name: string; delivery: string | null; rule: PriceRule; beads: BeadColor[] };
/** Cada vendedor tiene sus propios colores: el mismo código puede no ser el mismo tono. */
export type Stall = Seller & { hex: Record<string, string>; codes: ReadonlySet<string> };
export type Design = {
  id: string;
  sellerId: string;
  name: string;
  theme: string | null;
  description: string | null;
  price: number | null;
  photo: string | null;
  pattern: Pattern;
  hidden?: boolean; // sin publicar: solo la ve su dueño, en el diseñador
};
export type Draft = { pattern: Pattern; wristCm: number; designId: string | null; sellerId: string };
export type Asking = { name: string; sellerId: string; seller: string | null; price: number | null; priceText: string; designId: string | null; pattern: Pattern | null; wristCm: number; earring: boolean };

export const stallOf = (stalls: Stall[], id: string) => stalls.find((x) => x.id === id) ?? stalls[0];

export function WristSelect({ value, onChange }: { value: number; onChange: (cm: number) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(Number(e.target.value))}>
      {WRIST_SIZES.map((cm) => (
        <option key={cm} value={cm}>{cm} cm</option>
      ))}
    </select>
  );
}
