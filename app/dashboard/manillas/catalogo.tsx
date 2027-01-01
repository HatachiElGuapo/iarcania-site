import { Button, Card, Input, Labeled, Select } from "@/components/ui";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { BraceletCanvas } from "@/components/manillas/bracelet-canvas";
import type { braceletDesigns } from "@/lib/db/schema/manillas";
import type { HexByCode } from "@/lib/manillas/render";
import { sellerLabel } from "@/lib/manillas/shop";
import { isPhotoOnly } from "@/lib/manillas/pattern";
import { piecePath } from "@/lib/manillas/share";
import { ActionForm } from "./action-form";
import { Compartir } from "./compartir";
import { Foto } from "./foto";
import { Subir } from "./subir";
import { addNotebookDesigns, deleteDesign, giveDesign, publishAll, updateDesign } from "./actions";

const plain = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function Catalogo({
  designs,
  others,
  hex,
  fromNotebook,
  store,
  isOpen,
  q = "",
}: {
  designs: (typeof braceletDesigns.$inferSelect)[];
  others: { id: string; sellerName: string | null; brand: string }[];
  hex: HexByCode;
  fromNotebook: number; // diseños del cuaderno que faltan por traer
  store: string; // la página de su tienda
  isOpen: boolean;
  q?: string;
}) {
  const allPublished = designs.every((d) => d.isPublished);
  const shown = designs.filter((d) => plain(`${d.name} ${d.theme ?? ""}`).includes(plain(q.trim())));

  return (
    <Card
      title="Catálogo"
      count={designs.length}
      action={<a href={`${store}#disena`} className="focus-ring rounded-ui-sm hover:text-ink">Dibujar una nueva →</a>}
      flush
    >
      <Subir />
      {designs.length > 8 && (
        <form action="/dashboard/manillas" className="flex items-center gap-2.5 border-b border-line p-3.5">
          <input type="hidden" name="ver" value="catalogo" />
          <Input name="q" type="search" defaultValue={q} placeholder="Buscar por nombre o tema" aria-label="Buscar en el catálogo" className="min-w-0 flex-1" />
          <Button type="submit" size="sm" variant="secondary">Buscar</Button>
        </form>
      )}
      {designs.length > 0 && shown.length === 0 && <p className="p-4 text-body text-ink-muted">Ninguna pieza coincide con «{q}».</p>}
      {designs.length === 0 && (
        <p className="p-4 text-body text-ink-muted">Aquí salen las que vayas subiendo, para cambiarles la foto, el precio o quitarlas.</p>
      )}
      {(fromNotebook > 0 || designs.length > 1) && (
        <div className="flex flex-wrap items-center gap-2.5 border-b border-line p-3.5">
          {fromNotebook > 0 && (
            <ActionForm action={addNotebookDesigns} submitLabel={`Traer los diseños de mi cuaderno (${fromNotebook})`} variant="primary" />
          )}
          {designs.length > 1 && (
            <ActionForm
              action={publishAll}
              hidden={{ publish: allPublished ? "0" : "1" }}
              submitLabel={allPublished ? "Quitar todos de la tienda" : "Publicar todos"}
              variant={fromNotebook > 0 || allPublished ? "secondary" : "primary"}
            />
          )}
        </div>
      )}
      {shown.map((d) => (
        <article key={d.id} className="flex flex-wrap gap-3 border-b border-line p-3.5 last:border-b-0">
          {!isPhotoOnly(d.pattern) && <BraceletCanvas pattern={d.pattern} hex={hex} className="h-[110px] w-[96px] shrink-0" />}
          <div className="min-w-[220px] flex-1">
            <ActionForm
              action={updateDesign}
              hidden={{ id: d.id }}
              submitLabel="Guardar"
              className="flex flex-wrap items-end gap-2.5"
            >
              <Labeled label="Nombre" className="min-w-[130px] flex-1">
                <Input name="name" defaultValue={d.name} maxLength={60} required className="w-full" />
              </Labeled>
              <Labeled label="Precio">
                <Input name="price" inputMode="decimal" defaultValue={d.price ?? ""} placeholder="Por confirmar" className="w-[120px]" />
              </Labeled>
              <Labeled label="Tema">
                <Input name="theme" defaultValue={d.theme ?? ""} maxLength={30} className="w-[120px]" />
              </Labeled>
              <Labeled label="Descripción" className="basis-full">
                <Input name="description" defaultValue={d.description ?? ""} maxLength={200} className="w-full" />
              </Labeled>
              <label className="mr-auto flex items-center gap-2 py-2 text-body text-ink-muted">
                <input key={String(d.isPublished)} type="checkbox" name="isPublished" defaultChecked={d.isPublished} className="accent-accent" />
                Publicada en la tienda
              </label>
            </ActionForm>
            <Foto id={d.id} name={d.name} photo={d.photo} fixed={isPhotoOnly(d.pattern)} />
            <div className="mt-2.5"><Compartir path={piecePath(store, d)} name={d.name} visible={isOpen && d.isPublished} /></div>
          </div>
          {others.length > 0 && (
            <ActionForm action={giveDesign} hidden={{ id: d.id }} submitLabel="Pasar" className="flex items-start gap-1.5">
              <Select name="sellerId" defaultValue="" required aria-label={`Pasar ${d.name} a`} className="w-[130px]">
                <option value="" disabled>Es de…</option>
                {others.map((o) => <option key={o.id} value={o.id}>{sellerLabel(o)}</option>)}
              </Select>
            </ActionForm>
          )}
          <ConfirmDialog
            trigger={<Button variant="ghost" size="sm">Eliminar</Button>}
            title={`¿Eliminar ${d.name}?`}
            body="Se borra del catálogo para siempre. Los pedidos que ya la incluyen no cambian."
            action={deleteDesign}
            hidden={{ id: d.id }}
          />
        </article>
      ))}
    </Card>
  );
}
