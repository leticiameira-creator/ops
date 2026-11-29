import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerEnv, isMockMode } from "@/lib/env";
import {
  createVideoJob,
  getChannels,
  getProductById,
  getVideoJob,
  invalidateNotionCache,
  syncMockOffers,
  updateProductStatus,
  updateVideoJob,
} from "@/lib/notion-service";
import type { Channel } from "@/types";

export const dynamic = "force-dynamic";

const syncPayloadSchema = z.object({
  category_keyword: z.string().optional(),
});

const generatePayloadSchema = z.object({
  product_item_id: z.string().min(1, "Produto obrigatório"),
  notion_page_id: z.string().optional(),
  target_channel: z.enum(["youtube", "instagram", "both"]).default("both"),
  channel_ids: z.array(z.string().min(1)).optional(),
  format: z.string().default("Short/Reel 9:16"),
  template_name: z.string().min(1, "Template obrigatório"),
  extra_instruction: z.string().max(1000).optional(),
});

const generateImagePostPayloadSchema = z.object({
  product_item_id: z.string().min(1, "Produto obrigatório"),
  notion_page_id: z.string().optional(),
  product_name: z.string().min(1, "Nome do produto obrigatório"),
  price_min: z.coerce.number().min(0),
  image_url: z.string().optional().default(""),
  offer_link: z.string().optional().default(""),
  channel: z.string().min(1, "Canal obrigatório"),
  format: z.string().min(1, "Formato obrigatório"),
  extra_instruction: z.string().max(1000).optional(),
});

const approvePayloadSchema = z.object({
  job_id: z.string().min(1, "job_id obrigatório"),
  title: z.string().min(1).optional(),
  description: z.string().optional(),
  tags: z.array(z.string()).optional(),
  affiliate_short_link: z.string().nullable().optional(),
  sub_id: z.string().nullable().optional(),
  price_min: z.union([z.number(), z.string(), z.null()]).optional(),
  channel_id: z.string().min(1).optional(),
  channel_name: z.string().min(1).optional(),
  scheduled_for: z.string().nullable().optional(),
});

const regeneratePayloadSchema = z.object({
  job_id: z.string().min(1, "job_id obrigatório"),
  feedback_notes: z
    .string()
    .trim()
    .min(3, "Escreva uma anotação descrevendo o que deve ser ajustado."),
});

const triggerSchema = z.object({
  action: z.enum([
    "sync_offers",
    "generate_video",
    "generate_image_post",
    "approve_video",
    "regenerate_video",
  ]),
  payload: z.record(z.unknown()).optional().default({}),
});

class N8nWebhookError extends Error {
  webhookUrl: string;
  upstreamStatus: number | null;
  detail: string;

  constructor(
    message: string,
    webhookUrl: string,
    upstreamStatus: number | null,
    detail: string,
  ) {
    super(message);
    this.name = "N8nWebhookError";
    this.webhookUrl = webhookUrl;
    this.upstreamStatus = upstreamStatus;
    this.detail = detail;
  }
}

async function forwardWebhookToN8n(
  action: string,
  payload: Record<string, unknown>,
): Promise<{
  forwarded: boolean;
  webhookUrl?: string;
  status?: number;
  body?: unknown;
}> {
  const env = getServerEnv();
  if (isMockMode()) {
    return { forwarded: false };
  }

  const targetUrl = `${env.n8nWebhookBaseUrl}/${action}`;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (env.n8nWebhookSecret) {
    headers["X-OrqueOps-Secret"] = env.n8nWebhookSecret;
  }

  console.log(`[OrqueOps -> n8n] POST ${targetUrl}`);

  let res: Response;
  try {
    res = await fetch(targetUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        action,
        payload,
        triggered_at: new Date().toISOString(),
      }),
      cache: "no-store",
    });
  } catch (err) {
    const causeMsg =
      err instanceof Error && err.cause instanceof Error
        ? err.cause.message
        : "";
    const detail = [
      err instanceof Error ? err.message : "Erro de rede desconhecido",
      causeMsg,
    ]
      .filter(Boolean)
      .join(" | ");
    console.error(`[OrqueOps <- n8n] FALHA DE REDE em ${targetUrl}: ${detail}`);
    throw new N8nWebhookError(
      `Falha ao conectar no webhook n8n (${targetUrl})`,
      targetUrl,
      null,
      detail,
    );
  }

  const rawText = await res.text().catch(() => "");
  const preview = rawText.replace(/\s+/g, " ").trim().slice(0, 300);
  console.log(
    `[OrqueOps <- n8n] ${targetUrl} -> HTTP ${res.status} (${preview || "corpo vazio"})`,
  );

  if (!res.ok) {
    throw new N8nWebhookError(
      `n8n retornou HTTP ${res.status} em ${targetUrl}`,
      targetUrl,
      res.status,
      preview || res.statusText || "Sem detalhes na resposta",
    );
  }

  let json: unknown = null;
  try {
    json = rawText ? JSON.parse(rawText) : { ok: true };
  } catch {
    json = { ok: true, raw: preview };
  }
  return {
    forwarded: true,
    webhookUrl: targetUrl,
    status: res.status,
    body: json,
  };
}

function resolveTargetChannels(
  channels: Channel[],
  targetChannel: "youtube" | "instagram" | "both",
  explicitIds?: string[],
): Array<{ id: string; name: string; platform: "youtube" | "instagram" }> {
  if (explicitIds && explicitIds.length > 0) {
    const matched = channels.filter((c) => explicitIds.includes(c.id));
    if (matched.length > 0) return matched;
  }

  const offerChannels = channels.filter(
    (c) => c.channel_type === "shopee_offers" && c.status !== "paused",
  );
  const pool = offerChannels.length > 0 ? offerChannels : channels;

  if (pool.length > 0) {
    if (targetChannel === "both") {
      const yt = pool.find((c) => c.platform === "youtube");
      const ig = pool.find((c) => c.platform === "instagram");
      const picked = [yt, ig].filter((c): c is Channel => Boolean(c));
      if (picked.length > 0) return picked;
    } else {
      const single = pool.find((c) => c.platform === targetChannel);
      if (single) return [single];
    }
    return pool.slice(0, 1);
  }

  if (targetChannel === "both") {
    return [
      { id: "YouTube Shorts", name: "YouTube Shorts", platform: "youtube" },
      { id: "Instagram Reels", name: "Instagram Reels", platform: "instagram" },
    ];
  }
  return [
    targetChannel === "instagram"
      ? { id: "Instagram Reels", name: "Instagram Reels", platform: "instagram" }
      : { id: "YouTube Shorts", name: "YouTube Shorts", platform: "youtube" },
  ];
}

function revalidateAllViews() {
  revalidatePath("/");
  revalidatePath("/radar");
  revalidatePath("/fila");
  revalidatePath("/canais");
}

export async function POST(request: NextRequest) {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  const outer = triggerSchema.safeParse(raw);
  if (!outer.success) {
    return NextResponse.json(
      { error: "Ação inválida", issues: outer.error.flatten() },
      { status: 400 },
    );
  }

  const { action, payload } = outer.data;
  const mockMode = isMockMode();
  const env = getServerEnv();

  try {
    if (action === "sync_offers") {
      const parsed = syncPayloadSchema.safeParse(payload);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "Payload inválido para sync_offers" },
          { status: 400 },
        );
      }

      if (mockMode) {
        const synced = await syncMockOffers();
        invalidateNotionCache("products");
        revalidateAllViews();
        return NextResponse.json({
          ok: true,
          mock: true,
          action,
          message: `${synced.syncedCount} ofertas sincronizadas no Radar da Shopee.`,
          syncedCount: synced.syncedCount,
        });
      }

      const webhook = await forwardWebhookToN8n(action, parsed.data);
      invalidateNotionCache("products");
      revalidateAllViews();
      return NextResponse.json({
        ok: true,
        mock: false,
        action,
        message: "Sincronização da Shopee disparada no n8n.",
        webhook,
      });
    }

    if (action === "generate_video") {
      const parsed = generatePayloadSchema.safeParse(payload);
      if (!parsed.success) {
        return NextResponse.json(
          {
            error: "Dados inválidos para geração de vídeo",
            issues: parsed.error.flatten(),
          },
          { status: 400 },
        );
      }

      const data = parsed.data;
      const [product, channels] = await Promise.all([
        getProductById(data.notion_page_id ?? data.product_item_id),
        getChannels().catch(() => []),
      ]);

      if (!product) {
        return NextResponse.json(
          { error: "Produto não encontrado." },
          { status: 404 },
        );
      }

      const selectedChannels = resolveTargetChannels(
        channels,
        data.target_channel,
        data.channel_ids,
      );

      await updateProductStatus(product.notion_page_id, "na_fila");

      const createdJobs = [];
      const canPersistVideoInNotion = mockMode || Boolean(env.notionDbVideosId);

      if (canPersistVideoInNotion) {
        for (const ch of selectedChannels) {
          const subId = `${ch.platform === "youtube" ? "yt" : "ig"}_${product.category_keyword.slice(0, 6)}`;
          const job = await createVideoJob({
            product_item_id: product.item_id,
            channel_id: ch.id,
            channel_name: ch.name,
            video_type: "shopee_short",
            template_name: data.template_name,
            status: "pending_approval",
            video_url: mockMode ? `mock://preview/${product.item_id}` : null,
            thumbnail_url: product.image_url,
            title: `${product.product_name.slice(0, 62)} — ${product.price_discount_rate}% OFF na Shopee`,
            description: `${data.template_name} (${data.format}): Aproveite ${product.product_name} com ${product.price_discount_rate}% de desconto.\n\nLink oficial de afiliado abaixo!`,
            tags: [
              "#shopee",
              "#achadinhos",
              `#${product.category_keyword.replace(/[^a-zA-Z0-9]/g, "")}`,
              ch.platform === "youtube" ? "#shorts" : "#reels",
            ],
            affiliate_short_link: product.offer_link
              ? `${product.offer_link}${product.offer_link.includes("?") ? "&" : "?"}sub_id=${subId}`
              : null,
            sub_id: subId,
            feedback_notes: data.extra_instruction?.trim() || null,
          });
          createdJobs.push(job);
        }
      }

      if (!mockMode) {
        await forwardWebhookToN8n(action, {
          ...data,
          notion_page_id: product.notion_page_id,
          job_ids: createdJobs.map((j) => j.id),
        });
      }

      revalidateAllViews();

      return NextResponse.json({
        ok: true,
        mock: mockMode,
        action,
        message:
          createdJobs.length > 0
            ? `${createdJobs.length} job(s) criado(s) na fila com template "${data.template_name}".`
            : `Produto marcado como "na_fila" e workflow disparado no n8n.`,
        jobs: createdJobs,
      });
    }

    if (action === "generate_image_post") {
      const parsed = generateImagePostPayloadSchema.safeParse(payload);
      if (!parsed.success) {
        return NextResponse.json(
          {
            error: "Dados inválidos para gerar post de imagem",
            issues: parsed.error.flatten(),
          },
          { status: 400 },
        );
      }

      const data = parsed.data;
      const product = await getProductById(
        data.notion_page_id ?? data.product_item_id,
      );

      if (product) {
        await updateProductStatus(product.notion_page_id, "na_fila");
      }

      const canPersistVideoInNotion = mockMode || Boolean(env.notionDbVideosId);
      const imageUrl = data.image_url || product?.image_url || null;
      const offerLink = data.offer_link || product?.offer_link || "";
      const subId = `img_${data.channel.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 10)}`;
      const createdJobs = [];

      if (canPersistVideoInNotion) {
        const discountPct = product?.price_discount_rate ?? 0;
        const job = await createVideoJob({
          product_item_id: data.product_item_id,
          channel_id: data.channel,
          channel_name: data.channel,
          video_type: "shopee_short",
          media_type: "imagem",
          post_image_url: imageUrl,
          template_name: data.format,
          status: "pending_approval",
          video_url: null,
          thumbnail_url: imageUrl,
          title:
            discountPct > 0
              ? `${data.product_name.slice(0, 62)} — ${discountPct}% OFF na Shopee`
              : data.product_name.slice(0, 80),
          description: `${data.format} (${data.channel}): ${data.product_name} por R$ ${data.price_min.toFixed(2).replace(".", ",")}.\n\nLink oficial de afiliado abaixo!`,
          tags: [
            "#shopee",
            "#achadinhos",
            "#oferta",
            product
              ? `#${product.category_keyword.replace(/[^a-zA-Z0-9]/g, "")}`
              : "#promocao",
          ],
          affiliate_short_link: offerLink
            ? `${offerLink}${offerLink.includes("?") ? "&" : "?"}sub_id=${subId}`
            : null,
          sub_id: subId,
          feedback_notes: data.extra_instruction?.trim() || null,
        });
        createdJobs.push(job);
      }

      if (!mockMode) {
        await forwardWebhookToN8n(action, {
          ...data,
          notion_page_id: product?.notion_page_id ?? data.notion_page_id,
          job_ids: createdJobs.map((j) => j.id),
        });
      }

      revalidateAllViews();

      return NextResponse.json({
        ok: true,
        mock: mockMode,
        action,
        message:
          createdJobs.length > 0
            ? `Post de imagem (${data.format}) criado na fila para ${data.channel}.`
            : `Produto marcado como "na_fila" e geração de imagem disparada no n8n.`,
        jobs: createdJobs,
      });
    }

    if (action === "approve_video") {
      const parsed = approvePayloadSchema.safeParse(payload);
      if (!parsed.success) {
        return NextResponse.json(
          {
            error: "Dados inválidos para aprovação",
            issues: parsed.error.flatten(),
          },
          { status: 400 },
        );
      }

      const data = parsed.data;
      const existing = await getVideoJob(data.job_id);
      if (!existing) {
        return NextResponse.json(
          { error: "Job de vídeo não encontrado." },
          { status: 404 },
        );
      }

      const isScheduled = Boolean(data.scheduled_for);
      const nextStatus = isScheduled ? "approved" : "published";

      const updated = await updateVideoJob(data.job_id, {
        title: data.title ?? existing.title,
        description: data.description ?? existing.description,
        tags: data.tags ?? existing.tags,
        affiliate_short_link:
          data.affiliate_short_link !== undefined
            ? data.affiliate_short_link
            : existing.affiliate_short_link,
        sub_id: data.sub_id !== undefined ? data.sub_id : existing.sub_id,
        channel_id: data.channel_id ?? existing.channel_id,
        channel_name: data.channel_name ?? existing.channel_name,
        scheduled_for: data.scheduled_for ?? null,
        published_at: isScheduled ? null : new Date().toISOString(),
        status: nextStatus,
      });

      if (!mockMode) {
        await forwardWebhookToN8n(action, {
          ...data,
          status: nextStatus,
        });
      }

      revalidateAllViews();

      return NextResponse.json({
        ok: true,
        mock: mockMode,
        action,
        message: isScheduled
          ? "Vídeo aprovado e agendado para publicação."
          : "Vídeo aprovado e enviado para publicação!",
        job: updated,
      });
    }

    const parsed = regeneratePayloadSchema.safeParse(payload);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ??
            "Informe as anotações para refazer o vídeo.",
          issues: parsed.error.flatten(),
        },
        { status: 400 },
      );
    }

    const data = parsed.data;
    const updated = await updateVideoJob(data.job_id, {
      feedback_notes: data.feedback_notes,
      status: "rendering",
    });

    if (!updated) {
      return NextResponse.json(
        { error: "Job de vídeo não encontrado." },
        { status: 404 },
      );
    }

    if (!mockMode) {
      await forwardWebhookToN8n(action, data);
    }

    revalidateAllViews();

    return NextResponse.json({
      ok: true,
      mock: mockMode,
      action,
      message: "Solicitação de refação enviada ao n8n. Job em renderização.",
      job: updated,
    });
  } catch (err) {
    if (err instanceof N8nWebhookError) {
      return NextResponse.json(
        {
          ok: false,
          error: err.message,
          webhookUrl: err.webhookUrl,
          upstreamStatus: err.upstreamStatus,
          detail: err.detail,
        },
        { status: 502 },
      );
    }

    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Falha ao executar gatilho n8n",
      },
      { status: 502 },
    );
  }
}
