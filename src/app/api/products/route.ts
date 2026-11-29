import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getProducts } from "@/lib/notion-service";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  search: z.string().optional(),
  minProfit: z.coerce.number().min(0).optional(),
  minCommissionPct: z.coerce.number().min(0).max(100).optional(),
  minSales: z.coerce.number().min(0).optional(),
  status: z
    .enum(["all", "radar", "na_fila", "publicado", "ignorado"])
    .optional(),
  sortBy: z
    .enum(["profit_desc", "sales_desc", "commission_desc", "discount_desc"])
    .optional(),
});

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const parsed = querySchema.safeParse({
    search: sp.get("search") ?? undefined,
    minProfit: sp.get("minProfit") ?? undefined,
    minCommissionPct: sp.get("minCommissionPct") ?? undefined,
    minSales: sp.get("minSales") ?? undefined,
    status: sp.get("status") ?? undefined,
    sortBy: sp.get("sortBy") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Parâmetros de filtro inválidos", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const products = await getProducts(parsed.data);
    return NextResponse.json({ products });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro ao consultar produtos no Notion",
      },
      { status: 502 },
    );
  }
}
