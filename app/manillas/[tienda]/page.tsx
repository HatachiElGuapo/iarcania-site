import { notFound } from "next/navigation";
import { getShopBySlug } from "@/lib/manillas/shop";
import { Vitrina, vitrinaMetadata } from "../vitrina";

// La tienda de cada vendedor invitado, aparte de la principal.
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ tienda: string }>; searchParams: Promise<{ pieza?: string | string[] }> };

export const generateMetadata = async ({ params, searchParams }: Props) =>
  vitrinaMetadata(await getShopBySlug((await params).tienda), (await searchParams).pieza);

export default async function TiendaVendedorPage({ params, searchParams }: Props) {
  const shop = await getShopBySlug((await params).tienda);
  if (!shop) notFound();
  return <Vitrina shop={shop} piece={(await searchParams).pieza} />;
}
