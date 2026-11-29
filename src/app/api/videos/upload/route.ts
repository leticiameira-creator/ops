import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { updateVideoJob } from "@/lib/notion-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB
const UPSTREAM_UPLOAD_URL = "https://n8n.mirau.com.br/videos/upload";

export async function POST(request: NextRequest) {
  let incoming: FormData;
  try {
    incoming = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Corpo FormData inválido." },
      { status: 400 },
    );
  }

  const fileEntry = incoming.get("file");
  const notionPageId = String(incoming.get("notionPageId") ?? "").trim();
  const rawSubId = String(incoming.get("subId") ?? "").trim();

  if (!notionPageId) {
    return NextResponse.json(
      { error: "notionPageId é obrigatório." },
      { status: 400 },
    );
  }

  if (!(fileEntry instanceof Blob) || fileEntry.size === 0) {
    return NextResponse.json(
      { error: "Arquivo MP4 inválido ou vazio." },
      { status: 400 },
    );
  }

  const fileName =
    fileEntry instanceof File ? fileEntry.name.toLowerCase() : "video.mp4";
  const mime = (fileEntry.type || "").toLowerCase();
  const isMp4 = fileName.endsWith(".mp4") || mime === "video/mp4";

  if (!isMp4) {
    return NextResponse.json(
      { error: "Formato não suportado. Envie um arquivo .mp4." },
      { status: 400 },
    );
  }

  if (fileEntry.size > MAX_VIDEO_BYTES) {
    return NextResponse.json(
      { error: "Arquivo excede o limite máximo de 100 MB." },
      { status: 400 },
    );
  }

  const safeSubId =
    rawSubId.replace(/[^a-zA-Z0-9_-]/g, "") ||
    `flow_${notionPageId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 12)}`;

  const forwardForm = new FormData();
  forwardForm.append("file", fileEntry, `${safeSubId}.mp4`);
  forwardForm.append("subId", safeSubId);
  forwardForm.append("notionPageId", notionPageId);

  const apiKey =
    process.env.VIDEO_RENDERER_API_KEY?.trim() || "render_secret_dev_12345";

  let upstreamRes: Response;
  try {
    upstreamRes = await fetch(UPSTREAM_UPLOAD_URL, {
      method: "POST",
      headers: {
        "X-API-Key": apiKey,
      },
      body: forwardForm,
      cache: "no-store",
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "Falha ao conectar no servidor de vídeos.",
        detail: err instanceof Error ? err.message : "Erro de rede.",
      },
      { status: 502 },
    );
  }

  const rawText = await upstreamRes.text().catch(() => "");
  let parsedBody: Record<string, unknown> = {};
  try {
    parsedBody = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
  } catch {
    parsedBody = {};
  }

  if (!upstreamRes.ok) {
    return NextResponse.json(
      {
        error: `Upload recusado pelo servidor (${upstreamRes.status}).`,
        detail:
          (typeof parsedBody.error === "string" && parsedBody.error) ||
          rawText.slice(0, 300) ||
          upstreamRes.statusText,
      },
      { status: 502 },
    );
  }

  const returnedUrl =
    (typeof parsedBody.videoUrl === "string" && parsedBody.videoUrl) ||
    (typeof parsedBody.video_url === "string" && parsedBody.video_url) ||
    (typeof parsedBody.url === "string" && parsedBody.url) ||
    `https://n8n.mirau.com.br/videos/${encodeURIComponent(safeSubId)}.mp4`;

  try {
    const updatedJob = await updateVideoJob(notionPageId, {
      video_url: returnedUrl,
    });

    revalidatePath("/");
    revalidatePath("/fila");

    return NextResponse.json({
      ok: true,
      videoUrl: returnedUrl,
      subId: safeSubId,
      job: updatedJob,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: "Upload concluído, mas falhou ao atualizar URL Midia no Notion.",
        videoUrl: returnedUrl,
        detail: err instanceof Error ? err.message : "Erro inesperado.",
      },
      { status: 502 },
    );
  }
}
