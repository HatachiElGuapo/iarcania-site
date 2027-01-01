import { getShop } from "@/lib/manillas/shop";
import { Vitrina, vitrinaMetadata } from "./vitrina";

// Pública: el middleware solo protege /dashboard. Es la tienda de quien administra.
export const dynamic = "force-dynamic";
type Props = { searchParams: Promise<{ pieza?: string | string[] }> };

export const generateMetadata = async ({ searchParams }: Props) => vitrinaMetadata(await getShop(), (await searchParams).pieza);

export default async function ManillasPage({ searchParams }: Props) {
  return <Vitrina shop={await getShop()} piece={(await searchParams).pieza} />;
}
