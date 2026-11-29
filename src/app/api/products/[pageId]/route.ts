import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { updateProductStatus } from "@/lib/notion-service";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  status: z.enum(["radar", "na_fila", "publicado", "ignorado"]),
});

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

  const parsed = patchSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Status inválido", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const updated = await updateProductStatus(pageId, parsed.data.status);
    if (!updated) {
      return NextResponse.json(
        { error: "Produto não encontrado" },
        { status: 404 },
      );
    }

    revalidatePath("/");
    revalidatePath("/radar");

    return NextResponse.json({ product: updated });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro ao atualizar produto no Notion",
      },
      { status: 502 },
    );
  }
}
