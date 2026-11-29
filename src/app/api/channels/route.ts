import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createChannel, getChannels, updateChannel } from "@/lib/notion-service";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  channelType: z.enum(["shopee_offers", "curiosities"]).optional(),
});

const createChannelSchema = z.object({
  name: z.string().trim().min(2, "Nome obrigatório"),
  platform: z.enum(["youtube", "instagram"]),
  channel_type: z
    .enum(["shopee_offers", "curiosities"])
    .optional()
    .default("shopee_offers"),
  handle: z.string().trim().min(1).optional().default(""),
  followers_count: z.coerce.number().int().min(0).optional().default(0),
  status: z.enum(["active", "warning", "paused"]).default("active"),
  default_voice: z.string().trim().nullable().optional(),
  daily_goal: z.coerce.number().int().min(0).optional(),
  posted_today: z.coerce.number().int().min(0).optional(),
  default_sub_id: z.string().trim().nullable().optional(),
});

const patchChannelSchema = z.object({
  id: z.string().min(1, "ID do canal obrigatório"),
  name: z.string().trim().min(2).optional(),
  platform: z.enum(["youtube", "instagram"]).optional(),
  channel_type: z.enum(["shopee_offers", "curiosities"]).optional(),
  handle: z.string().trim().min(1).optional(),
  followers_count: z.coerce.number().int().min(0).optional(),
  status: z.enum(["active", "warning", "paused"]).optional(),
  default_voice: z.string().trim().nullable().optional(),
  daily_goal: z.coerce.number().int().min(0).optional(),
  posted_today: z.coerce.number().int().min(0).optional(),
  default_sub_id: z.string().trim().nullable().optional(),
});

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const parsed = querySchema.safeParse({
    channelType: sp.get("channelType") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Filtro channelType inválido" },
      { status: 400 },
    );
  }

  try {
    const channels = await getChannels(parsed.data.channelType);
    return NextResponse.json({ channels });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro ao consultar canais no Notion",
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

  const parsed = createChannelSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Dados inválidos para canal", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const channel = await createChannel(parsed.data);
    revalidatePath("/");
    revalidatePath("/canais");
    revalidatePath("/fila");
    return NextResponse.json({ channel }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Erro ao criar canal no Notion",
      },
      { status: 502 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  const parsed = patchChannelSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Dados inválidos para atualizar canal",
        issues: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const { id, ...patch } = parsed.data;
  try {
    const updated = await updateChannel(id, patch);
    if (!updated) {
      return NextResponse.json(
        { error: "Canal não encontrado" },
        { status: 404 },
      );
    }

    revalidatePath("/");
    revalidatePath("/canais");
    revalidatePath("/fila");

    return NextResponse.json({ channel: updated });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro ao atualizar canal no Notion",
      },
      { status: 502 },
    );
  }
}
