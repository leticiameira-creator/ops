import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const UPSTREAM_FINALIZE_URL = "https://n8n.mirau.com.br/videos/finalize";

const finalizeSchema = z.object({
  subId: z.string().trim().min(1, "subId obrigatório"),
  roteiro: z.string().optional().default(""),
  priceMin: z.union([z.number(), z.string(), z.null()]).optional(),
});

export async function POST(request: NextRequest) {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json(
      { error: "JSON inválido", detail: "Corpo da requisição malformado." },
      { status: 400 },
    );
  }

  const parsed = finalizeSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Dados inválidos para finalizar vídeo",
        detail: parsed.error.issues[0]?.message ?? "Verifique subId e roteiro.",
      },
      { status: 400 },
    );
  }

  const { subId, roteiro, priceMin } = parsed.data;
  const apiKey =
    process.env.VIDEO_RENDERER_API_KEY?.trim() || "render_secret_dev_12345";

  let upstreamRes: Response;
  try {
    upstreamRes = await fetch(UPSTREAM_FINALIZE_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": apiKey,
      },
      body: JSON.stringify({
        subId,
        roteiro,
        ...(priceMin !== undefined && priceMin !== null && priceMin !== ""
          ? { priceMin }
          : {}),
      }),
      cache: "no-store",
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "Falha ao conectar no serviço de finalização de vídeo.",
        detail: err instanceof Error ? err.message : "Erro de rede.",
      },
      { status: 502 },
    );
  }

  const rawText = await upstreamRes.text().catch(() => "");
  let parsedBody: Record<string, unknown> | null = null;
  try {
    parsedBody = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : null;
  } catch {
    parsedBody = null;
  }

  if (!upstreamRes.ok) {
    const detail =
      (parsedBody &&
        typeof parsedBody.detail === "string" &&
        parsedBody.detail) ||
      (parsedBody &&
        typeof parsedBody.error === "string" &&
        parsedBody.error) ||
      (parsedBody &&
        typeof parsedBody.message === "string" &&
        parsedBody.message) ||
      rawText.slice(0, 400) ||
      upstreamRes.statusText;

    return NextResponse.json(
      {
        error:
          (parsedBody &&
            typeof parsedBody.error === "string" &&
            parsedBody.error) ||
          `Erro ao finalizar vídeo (HTTP ${upstreamRes.status})`,
        detail,
      },
      { status: upstreamRes.status >= 400 ? upstreamRes.status : 502 },
    );
  }

  if (parsedBody) {
    return NextResponse.json(parsedBody, { status: 200 });
  }

  return NextResponse.json(
    {
      ok: true,
      subId,
      videoUrl: `https://n8n.mirau.com.br/videos/${encodeURIComponent(subId)}.mp4`,
      raw: rawText,
    },
    { status: 200 },
  );
}
