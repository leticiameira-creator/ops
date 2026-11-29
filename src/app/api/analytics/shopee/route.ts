import { NextRequest, NextResponse } from "next/server";
import { getShopeeAnalytics } from "@/lib/shopee-analytics";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const refresh = request.nextUrl.searchParams.get("refresh") === "1";

  try {
    const analytics = await getShopeeAnalytics({ forceRefresh: refresh });
    return NextResponse.json(analytics);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro ao consultar analytics da Shopee.",
      },
      { status: 502 },
    );
  }
}
