"use client";

import React, { useCallback, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coins,
  Copy,
  Download,
  Loader2,
  RefreshCw,
  Server,
  ShoppingBag,
  TrendingUp,
  Video,
} from "lucide-react";
import { CentralHermesChat } from "@/components/dashboard/CentralHermesChat";
import { DailyCommissionChart } from "@/components/dashboard/DailyCommissionChart";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ProductImage } from "@/components/ui/ProductImage";
import { useToast } from "@/components/ui/toast";
import type { ShopeeAnalyticsResponse } from "@/lib/shopee-analytics";
import {
  cleanFlowPrompt,
  cn,
  copyTextToClipboard,
  formatBRL,
  isMp4VideoUrl,
} from "@/lib/utils";
import type { VideoJob } from "@/types";

interface DashboardOverviewProps {
  initialAnalytics: ShopeeAnalyticsResponse;
  initialNextJob: VideoJob | null;
}

const AnalyticsAndQueueGrid = React.memo(function AnalyticsAndQueueGrid({
  analytics,
  nextJob,
  downloadingNextPhoto,
  onCopyNextPrompt,
  onDownloadNextPhoto,
}: {
  analytics: ShopeeAnalyticsResponse;
  nextJob: VideoJob | null;
  downloadingNextPhoto: boolean;
  onCopyNextPrompt: () => void;
  onDownloadNextPhoto: () => void;
}) {
  const { summary, byVideo, dailySeries } = analytics;
  const deltaPrefix = summary.deltaPercent > 0 ? "+" : "";

  const nextJobPrompt = cleanFlowPrompt(nextJob?.feedback_notes);
  const nextJobMediaUrl =
    nextJob?.video_url ??
    nextJob?.thumbnail_url ??
    nextJob?.product?.image_url ??
    null;
  const nextJobHasMp4 = isMp4VideoUrl(nextJob?.video_url);

  return (
    <div className="space-y-4">
      {analytics.warning ? (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span>Shopee Analytics: {analytics.warning}</span>
        </div>
      ) : null}

      {/* Linha 1: 4 Cards de KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-white/[0.08] bg-[#0c0c13]/82 hover:border-fuchsia-500/30 transition-colors p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
            <span>Vendas (Pedidos)</span>
            <ShoppingBag className="h-3.5 w-3.5 text-[#71717A]" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold text-[#F4F4F5]">
              {summary.totalOrders}
            </span>
            <span
              className={cn(
                "rounded-md border px-1.5 py-0.5 font-mono text-[11px] font-medium",
                summary.deltaPercent > 0
                  ? "border-[#10B981]/30 bg-[#10B981]/10 text-[#34D399]"
                  : summary.deltaPercent < 0
                    ? "border-[#EF4444]/30 bg-[#EF4444]/10 text-[#FCA5A5]"
                    : "border-white/[0.07] bg-[#121218] text-[#71717A]",
              )}
            >
              {deltaPrefix}
              {summary.deltaPercent.toFixed(1).replace(".", ",")}% vs 14d
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#0c0c13]/82 hover:border-fuchsia-500/30 transition-colors p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
            <span>Comissões Recebidas</span>
            <Coins className="h-3.5 w-3.5 text-[#10B981]" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold text-[#10B981]">
              {formatBRL(summary.totalCommission)}
            </span>
            <span className="font-mono text-[10px] text-[#71717A]">
              14 dias
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#0c0c13]/82 hover:border-fuchsia-500/30 transition-colors p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
            <span>Custos Estimados (VPS/Flow)</span>
            <Server className="h-3.5 w-3.5 text-[#71717A]" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold text-[#F4F4F5]">
              {formatBRL(summary.estimatedCost)}
            </span>
            <span className="font-mono text-[10px] text-[#71717A]">
              mensal
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-[#0c0c13]/82 hover:border-fuchsia-500/30 transition-colors p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#A1A1AA]">
            <span>ROI do Período</span>
            <TrendingUp className="h-3.5 w-3.5 text-[#10B981]" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span
              className={cn(
                "font-mono text-2xl font-semibold",
                summary.roiPercent < 0
                  ? "text-[#EF4444]"
                  : "text-[#10B981]",
              )}
            >
              {summary.roiPercent > 0 ? "+" : ""}
              {summary.roiPercent.toFixed(1).replace(".", ",")}%
            </span>
            <span className="font-mono text-[10px] text-[#71717A]">
              retorno
            </span>
          </div>
        </div>
      </div>

      {/* Linha 2: Grid 2 colunas (65% esquerda / 35% direita) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section
          className="lg:col-span-8 rounded-xl border border-white/[0.08] bg-[#0c0c13]/82 hover:border-fuchsia-500/30 transition-colors overflow-hidden"
          style={{ contain: "layout style" }}
        >
          <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-fuchsia-400" />
              <h2 className="text-xs font-medium uppercase tracking-wider text-[#A1A1AA]">
                Análise de Performance por Vídeo
              </h2>
            </div>
            <span className="font-mono text-[11px] text-[#71717A]">
              {byVideo.length} {byVideo.length === 1 ? "SubID" : "SubIDs"}
            </span>
          </div>

          {byVideo.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <ShoppingBag className="h-7 w-7 text-[#71717A] mb-2.5" />
              <p className="text-xs font-medium text-[#E4E4E7] max-w-sm">
                Nenhuma venda registrada pela API ainda — publique vídeos com
                SubID para acompanhar aqui
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="border-b border-white/[0.06] bg-[#09090d]/70 text-[11px] font-medium uppercase tracking-wider text-[#71717A]">
                  <tr>
                    <th className="py-2.5 pl-4 pr-3">Vídeo / SubID</th>
                    <th className="py-2.5 px-3 text-right">Vendas</th>
                    <th className="py-2.5 px-3 text-right">Comissão/un.</th>
                    <th className="py-2.5 px-3 text-right">Comissão Total</th>
                    <th className="py-2.5 pl-3 pr-4 text-right">ROI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {byVideo.map((row) => (
                    <tr
                      key={row.subId}
                      className="hover:bg-[#14141d]/70 transition-colors"
                    >
                      <td className="py-2.5 pl-4 pr-3 max-w-[300px]">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-white/[0.08] bg-[#060608]">
                            <ProductImage
                              src={row.thumbnailUrl}
                              alt={row.title}
                              fallbackLabel="Vídeo"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p
                              title={row.title}
                              className="truncate text-xs font-medium text-[#F4F4F5]"
                            >
                              {row.title}
                            </p>
                            <p className="font-mono text-[10px] text-[#71717A]">
                              {row.subId}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs text-[#E4E4E7]">
                        {row.orders}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs text-[#A1A1AA]">
                        {formatBRL(row.avgCommission)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs font-semibold text-[#10B981]">
                        {formatBRL(row.totalCommission)}
                      </td>
                      <td className="py-2.5 pl-3 pr-4 text-right font-mono text-xs">
                        <span
                          className={cn(
                            "font-medium",
                            row.roiPercent < 0
                              ? "text-[#EF4444]"
                              : "text-[#10B981]",
                          )}
                        >
                          {row.roiPercent > 0 ? "+" : ""}
                          {row.roiPercent.toFixed(0)}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Coluna Direita (35%, empilhada) */}
        <div className="lg:col-span-4 space-y-4">
          <section className="rounded-xl border border-white/[0.08] bg-[#0c0c13]/82 hover:border-fuchsia-500/30 transition-colors p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-medium uppercase tracking-wider text-[#A1A1AA]">
                Evolução Diária
              </h2>
              <span className="font-mono text-[10px] text-[#71717A]">14d</span>
            </div>
            <DailyCommissionChart data={dailySeries} />
          </section>

          <section className="rounded-xl border border-white/[0.08] bg-[#0c0c13]/82 hover:border-fuchsia-500/30 transition-colors overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-2.5">
              <h2 className="text-xs font-medium uppercase tracking-wider text-[#A1A1AA]">
                Próxima Aprovação
              </h2>
              <Link
                href="/fila"
                className="inline-flex items-center gap-1 text-xs text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors"
              >
                <span>Fila</span>
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            {nextJob ? (
              <div className="p-4 space-y-3">
                <Link
                  href="/fila"
                  className="group flex items-start gap-3 rounded-lg border border-white/[0.06] bg-[#09090d] p-2.5 hover:border-fuchsia-500/30 transition-colors"
                >
                  <div className="relative h-14 w-11 shrink-0 overflow-hidden rounded-md border border-white/[0.08] bg-[#121218]">
                    <ProductImage
                      src={nextJobMediaUrl}
                      alt={nextJob.title}
                      fallbackLabel="9:16"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <Badge
                        variant={
                          nextJob.media_type === "imagem" ? "default" : "shopee"
                        }
                      >
                        {nextJob.media_type === "imagem"
                          ? "Imagem"
                          : "Vídeo 9:16"}
                      </Badge>
                      {nextJob.sub_id ? (
                        <span className="font-mono text-[10px] text-[#71717A] truncate">
                          {nextJob.sub_id}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs font-medium text-[#F4F4F5] line-clamp-2 leading-snug group-hover:underline">
                      {nextJob.title}
                    </p>
                    <p className="text-[11px] text-[#71717A] truncate">
                      {nextJob.channel?.name ?? nextJob.channel_name}
                    </p>
                  </div>
                </Link>

                <div className="space-y-1.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="h-7 px-2 text-[11px]"
                      disabled={!nextJobPrompt}
                      onClick={onCopyNextPrompt}
                      title={
                        nextJobPrompt
                          ? "Copiar Prompt Google Flow"
                          : "Nenhum prompt gravado"
                      }
                    >
                      <Copy className="h-3 w-3" />
                      Copiar Prompt
                    </Button>

                    {nextJobHasMp4 ? (
                      <Badge
                        variant="emerald"
                        className="h-7 justify-center text-[11px]"
                      >
                        <Video className="h-3 w-3" />
                        MP4 pronto
                      </Badge>
                    ) : (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="h-7 px-2 text-[11px]"
                        disabled={!nextJobMediaUrl || downloadingNextPhoto}
                        onClick={onDownloadNextPhoto}
                      >
                        {downloadingNextPhoto ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Download className="h-3 w-3" />
                        )}
                        Baixar Foto
                      </Button>
                    )}
                  </div>

                  <Link href="/fila" className="block">
                    <Button variant="primary" size="sm" className="w-full">
                      Revisar e Aprovar
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center p-5 text-center">
                <CheckCircle2 className="h-6 w-6 text-[#10B981]/80 mb-2" />
                <p className="text-xs font-medium text-[#F4F4F5]">
                  Nenhum vídeo na fila ainda
                </p>
                <p className="mt-1 text-[11px] text-[#71717A]">
                  Gere um vídeo em Ofertas do Dia para revisar aqui.
                </p>
                <Link href="/fila" className="mt-3">
                  <Button variant="secondary" size="sm">
                    Abrir Aprovações
                  </Button>
                </Link>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
});

export function DashboardOverview({
  initialAnalytics,
  initialNextJob,
}: DashboardOverviewProps) {
  const { pushToast } = useToast();

  const [analytics, setAnalytics] =
    useState<ShopeeAnalyticsResponse>(initialAnalytics);
  const [refreshingAnalytics, setRefreshingAnalytics] = useState(false);
  const [nextJob] = useState<VideoJob | null>(initialNextJob);
  const [hasChatMessages, setHasChatMessages] = useState(false);
  const [showContextInChat, setShowContextInChat] = useState(false);
  const [downloadingNextPhoto, setDownloadingNextPhoto] = useState(false);

  const handleRefreshAnalytics = useCallback(async () => {
    setRefreshingAnalytics(true);
    try {
      const res = await fetch("/api/analytics/shopee?refresh=1", {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Falha ao atualizar métricas da Shopee.");
      const data = (await res.json()) as ShopeeAnalyticsResponse;
      setAnalytics(data);
      pushToast({
        title: "Métricas da Shopee atualizadas",
        type: "success",
      });
    } catch (err) {
      pushToast({
        title: "Erro ao atualizar analytics",
        description: err instanceof Error ? err.message : "Tente novamente.",
        type: "error",
      });
    } finally {
      setRefreshingAnalytics(false);
    }
  }, [pushToast]);

  const handleCopyNextPrompt = useCallback(async () => {
    const prompt = cleanFlowPrompt(nextJob?.feedback_notes);
    if (!prompt) return;
    const copied = await copyTextToClipboard(prompt);
    if (copied) {
      pushToast({ title: "Prompt Google Flow copiado", type: "success" });
    } else {
      pushToast({ title: "Erro ao copiar", type: "error" });
    }
  }, [nextJob?.feedback_notes, pushToast]);

  const handleDownloadNextPhoto = useCallback(async () => {
    const mediaUrl =
      nextJob?.video_url ??
      nextJob?.thumbnail_url ??
      nextJob?.product?.image_url ??
      null;
    if (!mediaUrl) return;
    setDownloadingNextPhoto(true);
    try {
      const response = await fetch(mediaUrl, { mode: "cors" });
      if (!response.ok) throw new Error("Falha ao baixar foto");
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      const safeName = (nextJob?.sub_id || "produto").replace(
        /[^a-zA-Z0-9_-]/g,
        "",
      );
      const ext = blob.type.includes("png")
        ? "png"
        : blob.type.includes("webp")
          ? "webp"
          : "jpg";
      anchor.href = objectUrl;
      anchor.download = `${safeName || "produto"}.${ext}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);
      pushToast({ title: "Foto baixada", type: "success" });
    } catch {
      window.open(mediaUrl, "_blank", "noopener,noreferrer");
      pushToast({
        title: "Foto aberta em nova aba",
        description: "Salve a imagem diretamente pelo navegador.",
        type: "info",
      });
    } finally {
      setDownloadingNextPhoto(false);
    }
  }, [nextJob, pushToast]);

  const contextVisible = !hasChatMessages || showContextInChat;

  return (
    <div className="mx-auto flex min-h-[calc(100vh-6.25rem)] max-w-6xl flex-col justify-between gap-5">
      <div className="flex-1 space-y-5 pt-1">
        {/* Cabeçalho limpo */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#0c0c13]/82 px-2.5 py-0.5 text-[11px] text-[#A1A1AA]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                Hermes Gateway • Notion API Conectado
              </span>

              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px]",
                  analytics.configured
                    ? "border-[#10B981]/30 bg-[#10B981]/10 text-[#34D399]"
                    : "border-white/[0.08] bg-[#0c0c13]/82 text-[#71717A]",
                )}
              >
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    analytics.configured ? "bg-[#10B981]" : "bg-[#71717A]",
                  )}
                />
                {analytics.configured
                  ? "API de Afiliados Shopee Ativa"
                  : "Shopee API não configurada"}
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-white">
              Central Hermes
              <span
                aria-hidden="true"
                className="inline-block ml-1.5 h-2 w-2 rounded-full bg-gradient-to-tr from-[#7c3aed] via-[#ec4899] to-[#fb923c]"
              />
            </h1>
          </div>

          <div className="flex items-center gap-2">
            {hasChatMessages ? (
              <button
                type="button"
                onClick={() => setShowContextInChat((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0c0c13]/82 px-2.5 py-1.5 text-xs text-[#A1A1AA] hover:border-fuchsia-500/30 hover:text-[#F4F4F5] transition-colors"
              >
                <span>Métricas & Fila</span>
                {showContextInChat ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            ) : (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={refreshingAnalytics}
                onClick={() => void handleRefreshAnalytics()}
              >
                <RefreshCw
                  className={cn(
                    "h-3.5 w-3.5",
                    refreshingAnalytics && "animate-spin",
                  )}
                />
                Atualizar Shopee
              </Button>
            )}
          </div>
        </div>

        {contextVisible ? (
          <AnalyticsAndQueueGrid
            analytics={analytics}
            nextJob={nextJob}
            downloadingNextPhoto={downloadingNextPhoto}
            onCopyNextPrompt={() => void handleCopyNextPrompt()}
            onDownloadNextPhoto={() => void handleDownloadNextPhoto()}
          />
        ) : null}

        {/* Chat e Voz isolados para digitação 60fps */}
        <CentralHermesChat onHasMessagesChange={setHasChatMessages} />
      </div>
    </div>
  );
}
