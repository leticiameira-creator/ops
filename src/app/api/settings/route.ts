import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getMaskedIntegrations, isMockMode } from "@/lib/env";
import {
  getRadarCutoffRules,
  saveRadarCutoffRules,
} from "@/lib/notion-service";

export const dynamic = "force-dynamic";

const rulesSchema = z.object({
  min_profit_brl: z.coerce.number().min(0).max(10000),
  min_commission_pct: z.coerce.number().min(0).max(100),
  max_price_brl: z.coerce.number().min(1).max(50000),
  min_sales: z.coerce.number().int().min(0).max(1000000),
});

export async function GET() {
  const rules = await getRadarCutoffRules();
  return NextResponse.json({
    rules,
    mockMode: isMockMode(),
    maskedIntegrations: getMaskedIntegrations(),
  });
}

export async function PATCH(request: NextRequest) {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  const parsed = rulesSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Parâmetros de corte inválidos", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const rules = await saveRadarCutoffRules(parsed.data);
  revalidatePath("/configuracoes");
  return NextResponse.json({ rules });
}
