import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerEnv, isMockMode } from "@/lib/env";
import {
  getChannels,
  getOpsKpis,
  getProducts,
  getVideoJobs,
} from "@/lib/notion-service";
import { formatBRL, formatPercent } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

const HERMES_HEADERS_TIMEOUT_MS = 30_000;
const HERMES_TOTAL_TIMEOUT_MS = 120_000;

const SSE_HEADERS: Record<string, string> = {
  "Content-Type": "text/event-stream; charset=utf-8",
  "Cache-Control": "no-cache, no-transform",
  Connection: "keep-alive",
  "X-Accel-Buffering": "no",
};

const chatPayloadSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["system", "user", "assistant"]),
        content: z.string().min(1).max(16000),
      }),
    )
    .min(1),
  sessionKey: z.string().min(1).max(128).optional().default("orqueops-web"),
});

async function buildMockAssistantResponse(userPrompt: string): Promise<string> {
  const lower = userPrompt.toLowerCase();
  const [products, jobs, channels, kpis] = await Promise.all([
    getProducts({ status: "all", sortBy: "profit_desc" }),
    getVideoJobs("all"),
    getChannels(),
    getOpsKpis(),
  ]);

  if (
    lower.includes("top") ||
    lower.includes("maior lucro") ||
    lower.includes("melhor")
  ) {
    const top3 = products
      .filter((p) => p.status !== "ignorado")
      .slice(0, 3);
    const rows = top3
      .map(
        (p, idx) =>
          `| #${idx + 1} | ${p.product_name.slice(0, 38)}... | ${formatBRL(p.price_min)} | ${formatPercent(p.commission_rate)} | **${formatBRL(p.estimated_profit)}** | ${p.status} |`,
      )
      .join("\n");

    return [
      `### Top 3 Ofertas por Lucro Estimado Hoje`,
      ``,
      `Analisei **${products.length} produtos** monitorados no Radar da Shopee:`,
      ``,
      `| Rank | Produto | Preço | Comissão | Lucro Est. | Status |`,
      `| --- | --- | --- | --- | --- | --- |`,
      rows,
      ``,
      `**Recomendação de ação imediata:**`,
      `- Priorize **${top3[0]?.product_name ?? "a oferta #1"}** no formato \`Short/Reel 9:16\` com template *Oferta Relâmpago* para maximizar margem por conversão.`,
      `- Você tem **${kpis.pendingVideos} vídeo(s)** aguardando aprovação em \`/fila\`.`,
    ].join("\n");
  }

  if (
    lower.includes("pendente") ||
    lower.includes("fila") ||
    lower.includes("aprova") ||
    lower.includes("vídeo") ||
    lower.includes("video")
  ) {
    const pending = jobs.filter((j) => j.status === "pending_approval");
    const rendering = jobs.filter(
      (j) => j.status === "rendering" || j.status === "queued",
    );

    if (pending.length === 0) {
      return `Não há vídeos com status \`pending_approval\` no momento. Existem **${rendering.length}** job(s) em renderização no n8n.`;
    }

    const listText = pending
      .map(
        (j, i) =>
          `${i + 1}. **${j.title}**\n   - Canal: \`${j.channel?.name ?? j.channel_name}\`\n   - Template: *${j.template_name}* • SubID: \`${j.sub_id ?? "padrão"}\``,
      )
      .join("\n");

    return [
      `### Fila de Aprovação Human-in-the-Loop`,
      ``,
      `Encontrei **${pending.length} vídeo(s) prontos** para revisão e **${rendering.length} em renderização**:`,
      ``,
      listText,
      ``,
      `> Acesse **Fila de Aprovação** (\`/fila\`) para validar o player 9:16, ajustar hashtags e publicar ou solicitar refação.`,
    ].join("\n");
  }

  if (
    lower.includes("cozinha") ||
    lower.includes("buscar") ||
    lower.includes("eletr") ||
    lower.includes("casa") ||
    lower.includes("beleza")
  ) {
    const terms = ["cozinha", "eletronicos", "casa", "beleza", "fitness", "tech"];
    const matchedTerm = terms.find((t) => lower.includes(t)) ?? "cozinha";
    const matched = products.filter(
      (p) =>
        p.category_keyword.toLowerCase().includes(matchedTerm) ||
        p.product_name.toLowerCase().includes(matchedTerm),
    );

    if (matched.length === 0) {
      return `Nenhum produto encontrado no radar para **"${matchedTerm}"**. Deseja disparar **Sincronizar Ofertas Agora** em \`/radar\`?`;
    }

    const bullets = matched
      .slice(0, 4)
      .map(
        (p) =>
          `- **${p.product_name}** — Preço \`${formatBRL(p.price_min)}\` • Comissão \`${formatPercent(p.commission_rate)}\` • Lucro **${formatBRL(p.estimated_profit)}** (\`${p.sales} vendas\`)`,
      )
      .join("\n");

    return [
      `### Ofertas encontradas para "${matchedTerm}" (${matched.length})`,
      ``,
      bullets,
      ``,
      `\`\`\`json`,
      `{`,
      `  "action": "generate_video",`,
      `  "product_item_id": "${matched[0].item_id}",`,
      `  "template": "Achadinho Problema-Solução"`,
      `}`,
      `\`\`\``,
      ``,
      `Posso enviar **${matched[0].product_name.slice(0, 32)}...** direto para geração em \`/radar\`.`,
    ].join("\n");
  }

  if (lower.includes("canal") || lower.includes("canais")) {
    const lines = channels
      .map(
        (c) =>
          `- **${c.name}** (\`${c.platform}\` / \`${c.channel_type}\`) — ${c.handle} • Status: **${c.status}**`,
      )
      .join("\n");
    return [
      `### Canais Conectados (${channels.length})`,
      ``,
      lines,
      ``,
      `Os canais de tipo \`curiosities\` já estão preparados no Notion para o segundo vertical de operação.`,
    ].join("\n");
  }

  return [
    `### Briefing Rápido — OrqueOps (Modo Mock)`,
    ``,
    `- **Canais ativos:** ${kpis.activeChannels}`,
    `- **Ofertas no Radar:** ${kpis.radarOffersToday} oportunidades`,
    `- **Vídeos pendentes de aprovação:** ${kpis.pendingVideos}`,
    `- **Comissão potencial em pipeline:** ${formatBRL(kpis.estimatedCommissionBrl)}`,
    ``,
    `Experimente perguntar sobre **"Top 3 ofertas com maior lucro hoje"**, **"Listar vídeos pendentes na fila"** ou **"Buscar ofertas de cozinha"**.`,
  ].join("\n");
}

function createMockSseStream(fullText: string): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const tokens = fullText.match(/(\S+\s*|\n)/g) ?? [fullText];

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for (const token of tokens) {
          const payload = JSON.stringify({
            id: "hermes-mock-stream",
            object: "chat.completion.chunk",
            choices: [
              {
                index: 0,
                delta: { content: token },
                finish_reason: null,
              },
            ],
          });
          controller.enqueue(encoder.encode(`data: ${payload}\n\n`));
          await new Promise((resolve) => setTimeout(resolve, 18));
        }
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        controller.close();
      } catch {
        controller.close();
      }
    },
  });
}

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Corpo JSON inválido" },
      { status: 400 },
    );
  }

  const parsed = chatPayloadSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Payload inválido para /api/hermes/chat",
        issues: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const { messages, sessionKey } = parsed.data;
  const env = getServerEnv();
  const mockMode = isMockMode();
  const lastUserMsg =
    [...messages].reverse().find((m) => m.role === "user")?.content ?? "";

  if (!mockMode && env.hermesApiUrl) {
    const targetUrl = `${env.hermesApiUrl}/v1/chat/completions`;
    const upstreamAbort = new AbortController();
    let abortReason:
      | "headers_timeout"
      | "stream_timeout"
      | "client_cancel"
      | null = null;

    const onClientAbort = () => {
      if (!abortReason) {
        abortReason = "client_cancel";
      }
      upstreamAbort.abort();
    };

    if (request.signal.aborted) {
      onClientAbort();
    } else {
      request.signal.addEventListener("abort", onClientAbort, { once: true });
    }

    let headersTimer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
      abortReason = "headers_timeout";
      upstreamAbort.abort();
    }, HERMES_HEADERS_TIMEOUT_MS);

    let totalTimer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
      abortReason = "stream_timeout";
      upstreamAbort.abort();
    }, HERMES_TOTAL_TIMEOUT_MS);

    const clearHeadersTimer = () => {
      if (headersTimer !== null) {
        clearTimeout(headersTimer);
        headersTimer = null;
      }
    };

    const cleanupAll = () => {
      clearHeadersTimer();
      if (totalTimer !== null) {
        clearTimeout(totalTimer);
        totalTimer = null;
      }
      request.signal.removeEventListener("abort", onClientAbort);
    };

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "X-Hermes-Session-Key": sessionKey,
      };
      if (env.hermesApiKey) {
        headers.Authorization = `Bearer ${env.hermesApiKey}`;
      }

      const upstream = await fetch(targetUrl, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: env.hermesModel,
          messages,
          stream: true,
        }),
        cache: "no-store",
        signal: upstreamAbort.signal,
      });

      clearHeadersTimer();

      if (upstream.ok) {
        const contentType = (
          upstream.headers.get("content-type") ?? ""
        ).toLowerCase();

        if (contentType.includes("application/json")) {
          const json = (await upstream.json().catch(() => ({}))) as {
            choices?: Array<{
              message?: { content?: string };
              delta?: { content?: string };
            }>;
            reply?: string;
            content?: string;
          };
          cleanupAll();
          const textReply =
            json.choices?.[0]?.message?.content ??
            json.choices?.[0]?.delta?.content ??
            json.reply ??
            json.content ??
            "";
          return new Response(
            createMockSseStream(
              textReply || "Resposta vazia retornada pelo Hermes Gateway.",
            ),
            {
              status: 200,
              headers: SSE_HEADERS,
            },
          );
        }

        if (upstream.body) {
          const reader = upstream.body.getReader();
          const encoder = new TextEncoder();
          let streamClosed = false;

          const safeStream = new ReadableStream<Uint8Array>({
            async start(controller) {
              try {
                while (!streamClosed) {
                  const { done, value } = await reader.read();
                  if (done) break;
                  if (value && value.byteLength > 0 && !streamClosed) {
                    controller.enqueue(value);
                  }
                }
              } catch (streamErr) {
                if (abortReason !== "client_cancel" && !streamClosed) {
                  console.error(
                    `[Ops <- Hermes Stream] Falha em ${targetUrl}:`,
                    streamErr,
                  );
                  const errMsg =
                    abortReason === "stream_timeout"
                      ? "Tempo limite de 120s excedido durante a resposta do Hermes na VPS."
                      : streamErr instanceof Error && streamErr.message
                        ? `Conexão com o Hermes interrompida: ${streamErr.message}`
                        : "Conexão com o Hermes interrompida durante o streaming.";
                  try {
                    const errorPayload = `\ndata: ${JSON.stringify({ error: errMsg })}\n\ndata: [DONE]\n\n`;
                    controller.enqueue(encoder.encode(errorPayload));
                  } catch {
                    // stream já encerrado pelo cliente
                  }
                }
              } finally {
                cleanupAll();
                try {
                  reader.releaseLock();
                } catch {
                  // lock já liberado
                }
                if (!streamClosed) {
                  streamClosed = true;
                  try {
                    controller.close();
                  } catch {
                    // controller já fechado
                  }
                }
              }
            },
            async cancel() {
              streamClosed = true;
              abortReason = abortReason ?? "client_cancel";
              cleanupAll();
              upstreamAbort.abort();
              await reader.cancel().catch(() => {});
            },
          });

          return new Response(safeStream, {
            status: 200,
            headers: SSE_HEADERS,
          });
        }
      }

      const rawDetail = await upstream.text().catch(() => "");
      cleanupAll();
      console.error(
        `[Ops <- Hermes] ${targetUrl} -> HTTP ${upstream.status}: ${rawDetail.slice(0, 500)}`,
      );

      let parsedErrorMsg = "";
      try {
        const parsedErr = JSON.parse(rawDetail) as {
          error?: string | { message?: string };
          message?: string;
        };
        if (typeof parsedErr.error === "string") {
          parsedErrorMsg = parsedErr.error;
        } else if (
          parsedErr.error &&
          typeof parsedErr.error.message === "string"
        ) {
          parsedErrorMsg = parsedErr.error.message;
        } else if (typeof parsedErr.message === "string") {
          parsedErrorMsg = parsedErr.message;
        }
      } catch {
        // usa texto bruto
      }

      const errorText =
        parsedErrorMsg ||
        `Hermes Gateway retornou HTTP ${upstream.status}${rawDetail ? `: ${rawDetail.slice(0, 220)}` : ""}`;

      return NextResponse.json(
        { error: errorText },
        { status: upstream.status >= 400 ? upstream.status : 502 },
      );
    } catch (err) {
      cleanupAll();

      const isTimeout =
        abortReason === "headers_timeout" ||
        abortReason === "stream_timeout" ||
        (err instanceof Error &&
          (err.name === "TimeoutError" || err.name === "AbortError"));

      console.error(`[Ops <- Hermes] Falha em ${targetUrl}:`, err);

      if (isTimeout) {
        return NextResponse.json(
          { error: "Tempo limite excedido ao consultar o Hermes na VPS." },
          { status: 504 },
        );
      }

      const message =
        err instanceof Error
          ? err.message
          : "Falha ao conectar ao Hermes Agent Gateway";

      return NextResponse.json({ error: message }, { status: 502 });
    }
  }

  let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
  try {
    const replyText = await Promise.race([
      buildMockAssistantResponse(lastUserMsg),
      new Promise<never>((_, reject) => {
        fallbackTimer = setTimeout(() => {
          const timeoutErr = new Error(
            "Tempo limite excedido ao consultar o Hermes na VPS.",
          );
          timeoutErr.name = "TimeoutError";
          reject(timeoutErr);
        }, HERMES_HEADERS_TIMEOUT_MS);
      }),
    ]);
    return new Response(createMockSseStream(replyText), {
      status: 200,
      headers: SSE_HEADERS,
    });
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === "TimeoutError";
    console.error("[Ops <- Hermes Mock/Notion] Falha:", err);
    return NextResponse.json(
      {
        error: isTimeout
          ? "Tempo limite excedido ao consultar o Hermes na VPS."
          : err instanceof Error
            ? err.message
            : "Erro ao consultar base operacional no Notion.",
      },
      { status: isTimeout ? 504 : 502 },
    );
  } finally {
    if (fallbackTimer !== null) {
      clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }
  }
}
