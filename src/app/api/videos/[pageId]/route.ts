import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { archiveVideoJob, updateVideoJob } from "@/lib/notion-service";
import type { VideoJobStatus } from "@/types";

export const dynamic = "force-dynamic";

const VIDEO_STATUS_PATCH_MAP: Record<string, VideoJobStatus> = {
  queued: "queued",
  rendering: "rendering",
  renderizando: "rendering",
  pending_approval: "pending_approval",
  pendente: "pending_approval",
  approved: "approved",
  aprovado: "approved",
  published: "published",
  publicado: "published",
  rejected: "rejected",
  rejeitado: "rejected",
  failed: "failed",
};

const patchVideoSchema = z.object({
  action: z.enum(["discard"]).optional(),
  channel_id: z.string().min(1).optional(),
  channel_name: z.string().min(1).optional(),
  platforms: z.array(z.string()).optional(),
  status: z.string().optional(),
  title: z.string().min(1).optional(),
  description: z.string().optional(),
  tags: z.union([z.array(z.string()), z.string()]).optional(),
  affiliate_short_link: z.string().nullable().optional(),
  sub_id: z.string().nullable().optional(),
  price_min: z.union([z.number(), z.string(), z.null()]).optional(),
  feedback_notes: z.string().nullable().optional(),
  video_url: z.string().nullable().optional(),
  scheduled_for: z.string().nullable().optional(),
  published_at: z.string().nullable().optional(),
});

function normalizePricePatch(
  raw: number | string | null | undefined,
): number | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null) return null;
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw >= 0
      ? Number(raw.toFixed(2))
      : undefined;
  }

  const cleaned = raw
    .replace(/R\$/gi, "")
    .replace(/\s+/g, "")
    .trim();
  if (!cleaned) return null;

  const normalized = cleaned.includes(",")
    ? cleaned.replace(/\./g, "").replace(",", ".")
    : cleaned;
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return undefined;
  return Number(parsed.toFixed(2));
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ pageId: string }> },
) {
  const { pageId } = await context.params;
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  const parsed = patchVideoSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Dados inválidos para vídeo", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { action, tags, status, price_min, ...rest } = parsed.data;
  const normalizedStatus =
    status !== undefined
      ? VIDEO_STATUS_PATCH_MAP[status.trim().toLowerCase()]
      : undefined;
  const normalizedPriceMin = normalizePricePatch(price_min);

  if (status !== undefined && !normalizedStatus) {
    return NextResponse.json(
      { error: `Status inválido: ${status}` },
      { status: 400 },
    );
  }

  if (action === "discard" || normalizedStatus === "rejected") {
    try {
      const archived = await archiveVideoJob(pageId);
      if (!archived) {
        return NextResponse.json(
          { error: "Vídeo não encontrado", message: "Vídeo não encontrado" },
          { status: 404 },
        );
      }

      revalidatePath("/");
      revalidatePath("/fila");
      revalidatePath("/canais");

      return NextResponse.json({
        ok: true,
        archived: true,
        id: pageId,
        job: { id: pageId, status: "rejected" },
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Erro ao arquivar vídeo no Notion";
      return NextResponse.json({ error: message, message }, { status: 502 });
    }
  }

  const normalizedTags =
    tags === undefined
      ? undefined
      : Array.isArray(tags)
        ? tags
        : tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean);

  try {
    const updated = await updateVideoJob(pageId, {
      ...rest,
      ...(normalizedStatus !== undefined ? { status: normalizedStatus } : {}),
      ...(normalizedTags !== undefined ? { tags: normalizedTags } : {}),
      ...(normalizedPriceMin !== undefined
        ? { price_min: normalizedPriceMin }
        : {}),
    });

    if (!updated) {
      return NextResponse.json(
        { error: "Vídeo não encontrado", message: "Vídeo não encontrado" },
        { status: 404 },
      );
    }

    revalidatePath("/");
    revalidatePath("/fila");
    revalidatePath("/canais");

    return NextResponse.json({ job: updated });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Erro ao atualizar vídeo no Notion";
    return NextResponse.json({ error: message, message }, { status: 502 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ pageId: string }> },
) {
  const { pageId } = await context.params;
  if (!pageId?.trim()) {
    return NextResponse.json(
      { error: "pageId obrigatório", message: "pageId obrigatório" },
      { status: 400 },
    );
  }

  try {
    const archived = await archiveVideoJob(pageId);
    if (!archived) {
      return NextResponse.json(
        { error: "Vídeo não encontrado", message: "Vídeo não encontrado" },
        { status: 404 },
      );
    }

    revalidatePath("/");
    revalidatePath("/fila");
    revalidatePath("/canais");

    return NextResponse.json({
      ok: true,
      archived: true,
      id: pageId,
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Erro ao enviar vídeo para a lixeira do Notion";
    return NextResponse.json({ error: message, message }, { status: 502 });
  }
}
