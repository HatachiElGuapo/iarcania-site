import { Badge, Button, Card } from "@/components/ui";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { sellerLabel } from "@/lib/manillas/shop";
import { Invitar } from "./invitar";
import { NuevaClave } from "./nueva-clave";
import { removeSeller } from "./actions";

export function Vendedores({ others }: { others: { id: string; sellerName: string | null; brand: string; isOpen: boolean }[] }) {
  return (
    <Card title="Otros vendedores" count={others.length} flush>
      {others.map((o) => (
        <div key={o.id} className="flex flex-wrap items-center gap-2 border-b border-line px-3.5 py-2">
          <span className="min-w-0 flex-1 truncate text-body text-ink">{sellerLabel(o)}</span>
          <Badge tone={o.isOpen ? "success" : "neutral"}>{o.isOpen ? "A la vista" : "Ocultas"}</Badge>
          <NuevaClave sellerId={o.id} name={sellerLabel(o)} />
          <ConfirmDialog
            trigger={<Button variant="ghost" size="sm">Quitar</Button>}
            title={`¿Quitar a ${sellerLabel(o)} de la tienda?`}
            body="Sus piezas dejan de salir. Sus diseños y pedidos quedan en su cuenta, pero para volver necesita otra invitación y poner de nuevo sus ajustes."
            action={removeSeller}
            hidden={{ id: o.id }}
          />
        </div>
      ))}
      <Invitar />
    </Card>
  );
}
