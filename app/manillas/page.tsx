import { getShop } from "@/lib/manillas/shop";
import { Vitrina, vitrinaMetadata } from "./vitrina";

// Pública: el middleware solo protege /dashboard. Es la tienda de quien administra.
export const dynamic = "force-dynamic";
export const generateMetadata = async () => vitrinaMetadata(await getShop());

export default async function ManillasPage() {
  return <Vitrina shop={await getShop()} />;
}
