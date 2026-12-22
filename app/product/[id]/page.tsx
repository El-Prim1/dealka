import { getFeedProduct } from "@/lib/feed";
import { ProductView } from "./ProductView";

export const dynamic = "force-dynamic";

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const product = getFeedProduct(decodeURIComponent(id));
  return <ProductView product={product} />;
}
