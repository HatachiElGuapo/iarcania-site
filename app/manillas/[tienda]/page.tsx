import { notFound } from "next/navigation";
import { getShopBySlug } from "@/lib/manillas/shop";
import { Vitrina, vitrinaMetadata } from "../vitrina";

// La tienda de cada vendedor invitado, aparte de la principal.
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ tienda: string }> };

export const generateMetadata = async ({ params }: Props) => vitrinaMetadata(await getShopBySlug((await params).tienda));

export default async function TiendaVendedorPage({ params }: Props) {
  const shop = await getShopBySlug((await params).tienda);
  if (!shop) notFound();
  return <Vitrina shop={shop} />;
}
