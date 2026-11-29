import { ShopeeRadarView } from "@/components/radar/ShopeeRadarView";
import { getProducts, getRadarCutoffRules } from "@/lib/notion-service";

export const dynamic = "force-dynamic";

export default async function RadarPage() {
  const [products, rules] = await Promise.all([
    getProducts({ sortBy: "profit_desc" }).catch(() => []),
    getRadarCutoffRules(),
  ]);

  return (
    <ShopeeRadarView
      initialProducts={products}
      configuredMinProfit={rules.min_profit_brl}
    />
  );
}
