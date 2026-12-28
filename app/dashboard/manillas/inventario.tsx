import { Card, Input } from "@/components/ui";
import type { braceletBeads } from "@/lib/db/schema/manillas";
import { ActionForm } from "./action-form";
import { addBead, setBeadStock } from "./actions";

const LOW_STOCK = 400;

export function Inventario({ beads }: { beads: (typeof braceletBeads.$inferSelect)[] }) {
  return (
    <Card title="Cuentas en inventario" count={beads.length} flush>
      {beads.map((b) => (
        <ActionForm
          key={b.id}
          action={setBeadStock}
          hidden={{ id: b.id }}
          submitLabel="Guardar"
          className="flex items-center gap-2 border-b border-line px-3.5 py-2"
        >
          <span aria-hidden className="h-5 w-5 shrink-0 rounded-ui border border-line-strong" style={{ background: b.hex }} />
          <span className="min-w-0 flex-1 truncate text-body text-ink">
            {b.name}
            {b.stock < LOW_STOCK && <span className="ml-1.5 text-meta text-danger">pocas</span>}
          </span>
          <Input
            key={b.stock}
            name="stock"
            type="number"
            min={0}
            max={1000000}
            defaultValue={b.stock}
            aria-label={`Cuentas de color ${b.name}`}
            className="w-[88px]"
          />
        </ActionForm>
      ))}
      <ActionForm action={addBead} submitLabel="Agregar" className="flex items-center gap-2 p-3.5">
        <input type="color" name="hex" defaultValue="#c0395b" aria-label="Color nuevo" className="focus-ring h-9 w-10 shrink-0 rounded-ui border border-line bg-canvas" />
        <Input name="name" placeholder="Color nuevo" maxLength={30} required className="min-w-0 flex-1" />
      </ActionForm>
    </Card>
  );
}
