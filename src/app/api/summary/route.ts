import { NextResponse } from "next/server";
import { isMockMode } from "@/lib/env";
import { getOpsKpis } from "@/lib/notion-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const kpis = await getOpsKpis();
  return NextResponse.json({
    kpis,
    mockMode: isMockMode(),
  });
}
