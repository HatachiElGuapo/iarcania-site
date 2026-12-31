import { Badge, Button, Card } from "@/components/ui";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { storePath } from "@/lib/manillas/host";
import { sellerLabel } from "@/lib/manillas/shop";
import { Invitar } from "./invitar";
import { NuevaClave } from "./nueva-clave";
import { removeSeller } from "./actions";

export function Vendedores({ others, origin }: { origin: string; others: { id: string; sellerName: string | null; brand: string; slug: string | null; isOpen: boolean }[] }) {
  return (
    <Card title="Otros vendedores" count={others.length} flush>
      {others.map((o) => (
        <div key={o.id} className="flex flex-wrap items-center gap-2 border-b border-line px-3.5 py-2">
          <a href={origin + storePath(o)} className="focus-ring min-w-0 flex-1 truncate rounded-ui-sm text-body text-ink hover:underline">{sellerLabel(o)}</a>
          <Badge tone={o.isOpen ? "success" : "neutral"}>{o.isOpen ? "Abierta" : "Cerrada"}</Badge>
          <NuevaClave sellerId={o.id} name={sellerLabel(o)} />
          <ConfirmDialog
            trigger={<Button variant="ghost" size="sm">Quitar</Button>}
            title={`¿Quitar la tienda de ${sellerLabel(o)}?`}
            body="Su página deja de existir. Sus diseños y pedidos quedan en su cuenta, pero para volver necesita otra invitación y poner de nuevo sus ajustes."
            action={removeSeller}
            hidden={{ id: o.id }}
          />
        </div>
      ))}
      <Invitar />
    </Card>
  );
}
