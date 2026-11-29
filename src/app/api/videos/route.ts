import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createVideoJob, getVideoJobs } from "@/lib/notion-service";
import type { VideoJobStatus } from "@/types";

export const dynamic = "force-dynamic";

const VIDEO_STATUS_FILTER_MAP: Record<string, VideoJobStatus | "all"> = {
  all: "all",
  todos: "all",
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

const querySchema = z.object({
  status: z.string().optional(),
});

const createVideoSchema = z.object({
  title: z.string().trim().min(1, "Título obrigatório"),
  description: z.string().optional().default(""),
  product_item_id: z.string().nullable().optional(),
  channel_id: z.string().optional(),
  channel_name: z.string().optional(),
  platforms: z.array(z.string()).optional(),
  media_type: z.enum(["video", "imagem"]).optional().default("video"),
  post_image_url: z.string().nullable().optional(),
  template_name: z.string().optional().default("Oferta Relâmpago"),
  video_url: z.string().nullable().optional(),
  thumbnail_url: z.string().nullable().optional(),
  affiliate_short_link: z.string().nullable().optional(),
  sub_id: z.string().nullable().optional(),
  tags: z
    .union([z.array(z.string()), z.string()])
    .optional()
    .default([]),
  feedback_notes: z.string().nullable().optional(),
  status: z.string().optional().default("pending_approval"),
});

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const parsed = querySchema.safeParse({
    status: sp.get("status") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Filtro de status inválido", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const rawStatus = (parsed.data.status ?? "all").trim().toLowerCase();
  const normalizedStatus = VIDEO_STATUS_FILTER_MAP[rawStatus];
  if (!normalizedStatus) {
    return NextResponse.json(
      { error: `Filtro de status inválido: ${parsed.data.status}` },
      { status: 400 },
    );
  }

  try {
    const jobs = await getVideoJobs(normalizedStatus);
    return NextResponse.json({ jobs });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro ao consultar vídeos no Notion",
      },
      { status: 502 },
    );
  }
}

export async function POST(request: NextRequest) {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  const parsed = createVideoSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Dados inválidos para vídeo", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const normalizedTags = Array.isArray(parsed.data.tags)
    ? parsed.data.tags
    : parsed.data.tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

  const statusKey = parsed.data.status.trim().toLowerCase();
  const mappedCreateStatus =
    VIDEO_STATUS_FILTER_MAP[statusKey] &&
    VIDEO_STATUS_FILTER_MAP[statusKey] !== "all"
      ? VIDEO_STATUS_FILTER_MAP[statusKey]
      : "pending_approval";

  try {
    const job = await createVideoJob({
      ...parsed.data,
      status: mappedCreateStatus,
      tags: normalizedTags,
    });

    revalidatePath("/");
    revalidatePath("/fila");
    revalidatePath("/canais");

    return NextResponse.json({ job }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro ao criar vídeo no Notion",
      },
      { status: 502 },
    );
  }
}
