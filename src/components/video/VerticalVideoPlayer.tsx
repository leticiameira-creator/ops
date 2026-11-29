"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Download,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ProductImage } from "@/components/ui/ProductImage";
import { cn, formatBRL } from "@/lib/utils";
import type { ShopeeProduct, VideoJobStatus } from "@/types";

interface VerticalVideoPlayerProps {
  videoUrl: string | null;
  thumbnailUrl: string | null;
  title: string;
  templateName: string;
  status: VideoJobStatus;
  subId?: string | null;
  product?: ShopeeProduct | null;
  compact?: boolean;
  playToggleSignal?: number;
  updatedAt?: string | null;
  downloadHref?: string | null;
}

function appendVideoCacheBuster(
  url: string | null,
  updatedAt: string | null | undefined,
  reloadAttempt: number,
): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (!parsed.searchParams.has("v") && updatedAt) {
      const ts = new Date(updatedAt).getTime();
      parsed.searchParams.set(
        "v",
        Number.isFinite(ts) && ts > 0 ? String(ts) : updatedAt,
      );
    }
    if (reloadAttempt > 0) {
      parsed.searchParams.set("r", String(reloadAttempt));
    }
    return parsed.toString();
  } catch {
    const sep = trimmed.includes("?") ? "&" : "?";
    if (reloadAttempt > 0) {
      return `${trimmed}${sep}r=${reloadAttempt}`;
    }
    return trimmed;
  }
}

function isPlayableVideoUrl(url: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim().toLowerCase();
  if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) {
    return false;
  }
  try {
    const pathname = new URL(trimmed).pathname.toLowerCase();
    return (
      pathname.endsWith(".mp4") ||
      pathname.endsWith(".webm") ||
      pathname.endsWith(".mov") ||
      pathname.endsWith(".m4v")
    );
  } catch {
    return (
      trimmed.includes(".mp4") ||
      trimmed.includes(".webm") ||
      trimmed.includes(".mov")
    );
  }
}

export function VerticalVideoPlayer({
  videoUrl,
  thumbnailUrl,
  title,
  templateName,
  status,
  subId,
  product,
  compact = false,
  playToggleSignal = 0,
  updatedAt = null,
  downloadHref = null,
}: VerticalVideoPlayerProps) {
  const isRealHttpVideo = isPlayableVideoUrl(videoUrl);

  const [videoFailed, setVideoFailed] = useState(false);
  const [reloadAttempt, setReloadAttempt] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [progress, setProgress] = useState(28);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastSignalRef = useRef(playToggleSignal);

  useEffect(() => {
    setVideoFailed(false);
    setReloadAttempt(0);
    setIsPlaying(false);
    setProgress(28);
  }, [videoUrl]);

  const isRendering = status === "rendering" || status === "queued";
  const showNativeVideo = isRealHttpVideo && !videoFailed;
  const effectiveVideoSrc = useMemo(
    () => appendVideoCacheBuster(videoUrl, updatedAt, reloadAttempt),
    [videoUrl, updatedAt, reloadAttempt],
  );

  useEffect(() => {
    if (playToggleSignal === lastSignalRef.current) return;
    lastSignalRef.current = playToggleSignal;

    if (showNativeVideo && videoRef.current) {
      if (videoRef.current.paused) {
        void videoRef.current.play().catch(() => {});
      } else {
        videoRef.current.pause();
      }
      return;
    }

    if (!isRendering) {
      setIsPlaying((p) => !p);
    }
  }, [playToggleSignal, showNativeVideo, isRendering]);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => {
      setProgress((prev) => (prev >= 100 ? 0 : prev + 4));
    }, 350);
    return () => clearInterval(timer);
  }, [isPlaying]);

  return (
    <div
      className={cn(
        "relative mx-auto w-full overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0A0A0B] shadow-cockpit aspect-[9/16]",
        compact ? "max-w-[240px]" : "max-w-[290px]",
      )}
    >
      {showNativeVideo && effectiveVideoSrc ? (
        <>
          <video
            key={effectiveVideoSrc}
            ref={videoRef}
            src={effectiveVideoSrc}
            poster={thumbnailUrl ?? undefined}
            controls
            playsInline
            preload="metadata"
            onError={() => setVideoFailed(true)}
            className="h-full w-full object-cover bg-black"
          />
          {isRendering ? (
            <div className="pointer-events-none absolute top-2.5 left-2.5 z-10 inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-black/75 px-2.5 py-1 text-[10px] font-medium text-amber-300">
              <Loader2 className="h-3 w-3 animate-spin shrink-0" />
              <span>Atualizando renderização...</span>
            </div>
          ) : null}
        </>
      ) : isRealHttpVideo && videoFailed ? (
        <div className="relative flex h-full w-full flex-col items-center justify-center gap-3 p-4 text-center bg-[#0A0A0B]">
          <AlertTriangle className="h-6 w-6 text-amber-400" />
          <p className="text-xs font-medium text-[#E4E4E7] leading-snug">
            Não foi possível carregar o vídeo no player.
          </p>
          <div className="flex flex-col gap-2 w-full max-w-[200px]">
            <button
              type="button"
              onClick={() => {
                setVideoFailed(false);
                setReloadAttempt((n) => n + 1);
              }}
              className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-fuchsia-500/35 bg-[#14141d] px-3 text-xs font-medium text-[#F4F4F5] hover:border-fuchsia-500/60 transition-colors"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Recarregar vídeo
            </button>
            {downloadHref ? (
              <a
                href={downloadHref}
                download
                className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#121218] px-3 text-xs font-medium text-[#E4E4E7] hover:border-white/[0.16] hover:text-[#F4F4F5] transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                Baixar Vídeo (MP4)
              </a>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="relative flex h-full w-full flex-col justify-between p-3.5 select-none">
          {/* Background */}
          <div className="absolute inset-0 bg-gradient-to-b from-[#18181B]/75 via-[#0A0A0B]/90 to-[#0A0A0B]" />
          {thumbnailUrl ? (
            <div className="absolute inset-0 opacity-20">
              <ProductImage
                src={thumbnailUrl}
                alt={title}
                className="blur-[1px]"
              />
            </div>
          ) : null}

          {/* Top overlay */}
          <div className="relative z-10 flex items-center justify-between gap-2">
            <Badge variant="shopee" className="text-[10px]">
              9:16 · {templateName}
            </Badge>
            {subId ? (
              <span className="rounded bg-black/75 px-1.5 py-0.5 font-mono text-[10px] text-[#A1A1AA] border border-white/[0.10]">
                {subId}
              </span>
            ) : null}
          </div>

          {/* Center Preview / Rendering State */}
          <div className="relative z-10 flex flex-col items-center justify-center text-center gap-3 my-auto">
            {isRendering ? (
              <div className="flex flex-col items-center gap-2 rounded-xl border border-white/[0.10] bg-[#111113]/90 px-4 py-4">
                <Loader2 className="h-6 w-6 animate-spin text-[#F97316]" />
                <p className="text-xs font-medium text-[#F4F4F5]">
                  {status === "queued"
                    ? "Na fila de renderização"
                    : "Renderizando vídeo no n8n..."}
                </p>
                <p className="text-[10px] text-[#71717A]">
                  O player MP4 aparecerá ao concluir
                </p>
              </div>
            ) : (
              <>
                {thumbnailUrl ? (
                  <div
                    className={cn(
                      "h-28 w-28 overflow-hidden rounded-2xl border border-white/[0.14] bg-[#111113] shadow-lg transition-transform duration-300",
                      isPlaying && "scale-105",
                    )}
                  >
                    <ProductImage src={thumbnailUrl} alt={title} />
                  </div>
                ) : null}

                {product ? (
                  <div className="rounded-xl border border-[#10B981]/30 bg-black/80 backdrop-blur px-3 py-1.5">
                    <p className="text-[10px] uppercase tracking-wider text-[#A1A1AA]">
                      Oferta Shopee · -{product.price_discount_rate}%
                    </p>
                    <p className="text-sm font-semibold text-[#10B981] font-mono">
                      {formatBRL(product.price_min)}
                    </p>
                  </div>
                ) : null}

                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  aria-label={isPlaying ? "Pausar prévia" : "Reproduzir prévia"}
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-[#F4F4F5]/15 text-[#F4F4F5] backdrop-blur border border-white/25 hover:bg-[#F4F4F5] hover:text-[#0A0A0B] transition-colors"
                >
                  {isPlaying ? (
                    <Pause className="h-5 w-5" />
                  ) : (
                    <Play className="h-5 w-5 ml-0.5" />
                  )}
                </button>
              </>
            )}
          </div>

          {/* Bottom Caption + Scrubber */}
          <div className="relative z-10 space-y-2">
            <div className="rounded-xl bg-black/75 backdrop-blur border border-white/[0.10] p-2.5">
              <div className="flex items-center gap-1 text-[10px] text-[#A1A1AA] mb-1">
                <Sparkles className="h-3 w-3" />
                <span>Prévia de Gancho & Legenda</span>
              </div>
              <p className="text-xs font-medium text-[#F4F4F5] line-clamp-2 leading-snug">
                {title}
              </p>
            </div>

            {!isRendering ? (
              <div className="space-y-1">
                <div className="h-1 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full bg-[#F4F4F5] transition-all duration-300"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono text-[#71717A]">
                  <span>
                    0:{String(Math.round((progress / 100) * 24)).padStart(2, "0")}{" "}
                    / 0:24
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsMuted((m) => !m)}
                    aria-label={isMuted ? "Ativar som simulado" : "Silenciar"}
                    className="text-[#A1A1AA] hover:text-[#F4F4F5]"
                  >
                    {isMuted ? (
                      <VolumeX className="h-3.5 w-3.5" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
