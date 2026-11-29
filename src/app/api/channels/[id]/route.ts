import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { updateChannel } from "@/lib/notion-service";

export const dynamic = "force-dynamic";

const updateChannelSchema = z.object({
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

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  const parsed = updateChannelSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Dados inválidos para atualizar canal", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const updated = await updateChannel(id, parsed.data);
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
