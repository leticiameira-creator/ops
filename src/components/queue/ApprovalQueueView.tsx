"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clapperboard,
  Clock,
  Copy,
  Download,
  Image as ImageIcon,
  Instagram,
  Keyboard,
  Loader2,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  Video,
  Youtube,
} from "lucide-react";
import { useOps } from "@/components/layout/OpsContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProductImage } from "@/components/ui/ProductImage";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { ImagePostPreview } from "@/components/video/ImagePostPreview";
import { VerticalVideoPlayer } from "@/components/video/VerticalVideoPlayer";
import {
  cleanFlowPrompt,
  cn,
  copyTextToClipboard,
  formatBRL,
  formatDateBR,
  isMp4VideoUrl,
  toDatetimeLocalValue,
} from "@/lib/utils";
import type { Channel, MediaType, VideoJob, VideoJobStatus } from "@/types";

type QueueFilter =
  | "pending_approval"
  | "rendering"
  | "approved"
  | "published"
  | "rejected"
  | "all";

const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;

function parsePriceInput(raw: string): number | null {
  const cleaned = raw
    .replace(/R\$/gi, "")
    .replace(/\s+/g, "")
    .trim();
  if (!cleaned) return null;
  const normalized = cleaned.includes(",")
    ? cleaned.replace(/\./g, "").replace(",", ".")
    : cleaned;
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Number(parsed.toFixed(2));
}

function formatPriceInput(val: number | null | undefined): string {
  if (typeof val !== "number" || !Number.isFinite(val) || val <= 0) {
    return "";
  }
  return val.toFixed(2).replace(".", ",");
}

const FILTER_OPTIONS: Array<{ value: QueueFilter; label: string }> = [
  { value: "pending_approval", label: "Pendente" },
  { value: "rendering", label: "Renderizando" },
  { value: "approved", label: "Aprovado" },
  { value: "published", label: "Publicado" },
  { value: "rejected", label: "Rejeitado" },
  { value: "all", label: "Todos" },
];

const STATUS_BADGE: Record<
  VideoJobStatus,
  {
    label: string;
    variant: "warning" | "shopee" | "emerald" | "danger" | "hermes" | "muted";
  }
> = {
  queued: { label: "Na Fila", variant: "muted" },
  rendering: { label: "Renderizando", variant: "warning" },
  pending_approval: { label: "Pendente", variant: "shopee" },
  approved: { label: "Agendado", variant: "hermes" },
  published: { label: "Publicado", variant: "emerald" },
  rejected: { label: "Rejeitado", variant: "danger" },
  failed: { label: "Falhou", variant: "danger" },
};

export function ApprovalQueueView({
  initialJobs,
  channels,
}: {
  initialJobs: VideoJob[];
  channels: Channel[];
}) {
  const { refreshSummary } = useOps();
  const { pushToast } = useToast();

  const [jobs, setJobs] = useState<VideoJob[]>(initialJobs);
  const [statusFilter, setStatusFilter] =
    useState<QueueFilter>("pending_approval");
  const [mediaFilter, setMediaFilter] = useState<"all" | MediaType>("all");
  const [selectedId, setSelectedId] = useState<string | null>(
    initialJobs.find((j) => j.status === "pending_approval")?.id ??
      initialJobs[0]?.id ??
      null,
  );

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [affiliateLink, setAffiliateLink] = useState("");
  const [subId, setSubId] = useState("");
  const [priceText, setPriceText] = useState("");
  const [channelName, setChannelName] = useState("");
  const [scheduledFor, setScheduledFor] = useState("");
  const [feedbackNotes, setFeedbackNotes] = useState("");
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [mobileView, setMobileView] = useState<"list" | "detail">("list");
  const [busyAction, setBusyAction] = useState<
    "approve" | "regenerate" | "reject" | "save" | null
  >(null);
  const [uploadingMp4, setUploadingMp4] = useState(false);
  const [finalizingVideo, setFinalizingVideo] = useState(false);
  const [downloadingPhoto, setDownloadingPhoto] = useState(false);
  const [playToggleSignal, setPlayToggleSignal] = useState(0);

  const feedbackInputRef = useRef<HTMLTextAreaElement | null>(null);
  const mp4InputRef = useRef<HTMLInputElement | null>(null);
  const localPriceOverridesRef = useRef<Record<string, number | null>>({});
  const lastSyncedJobIdRef = useRef<string | null>(null);

  const filteredJobs = useMemo(() => {
    let list = jobs;
    if (mediaFilter !== "all") {
      list = list.filter((j) => (j.media_type ?? "video") === mediaFilter);
    }
    if (statusFilter === "all") return list;
    if (statusFilter === "rendering") {
      return list.filter(
        (j) => j.status === "rendering" || j.status === "queued",
      );
    }
    return list.filter((j) => j.status === statusFilter);
  }, [jobs, statusFilter, mediaFilter]);

  const selectedJob = useMemo(() => {
    return (
      filteredJobs.find((j) => j.id === selectedId) ??
      filteredJobs[0] ??
      null
    );
  }, [filteredJobs, selectedId]);

  useEffect(() => {
    if (!selectedJob) {
      lastSyncedJobIdRef.current = null;
      return;
    }
    if (selectedJob.id === lastSyncedJobIdRef.current) {
      return;
    }
    lastSyncedJobIdRef.current = selectedJob.id;
    setSelectedId(selectedJob.id);
    setTitle(selectedJob.title);
    setDescription(selectedJob.description);
    setTagsText(selectedJob.tags.join(", "));
    setAffiliateLink(
      selectedJob.affiliate_short_link ?? selectedJob.product?.offer_link ?? "",
    );
    setSubId(selectedJob.sub_id ?? "");
    const hasOverride = Object.prototype.hasOwnProperty.call(
      localPriceOverridesRef.current,
      selectedJob.id,
    );
    const resolvedPrice = hasOverride
      ? localPriceOverridesRef.current[selectedJob.id]
      : (selectedJob.price_min ?? selectedJob.product?.price_min ?? null);
    setPriceText(formatPriceInput(resolvedPrice));
    setChannelName(selectedJob.channel?.name ?? selectedJob.channel_name ?? "");
    setScheduledFor(toDatetimeLocalValue(selectedJob.scheduled_for));
    setFeedbackNotes(selectedJob.feedback_notes ?? "");
    setHasUnsavedChanges(false);
  }, [selectedJob]);

  const handleSelectJob = useCallback((jobId: string) => {
    setSelectedId(jobId);
    setMobileView("detail");
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
      document.querySelector("main")?.scrollTo({ top: 0 });
    }
  }, []);

  const reloadJobs = useCallback(async () => {
    const res = await fetch("/api/videos?status=all", {
      cache: "no-store",
    });
    if (res.ok) {
      const data = (await res.json()) as { jobs: VideoJob[] };
      setJobs(data.jobs);
    }
    await refreshSummary();
  }, [refreshSummary]);

  const parseTags = (raw: string): string[] => {
    return raw
      .split(/[\s,]+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((t) => (t.startsWith("#") ? t : `#${t}`));
  };

  const toIsoSchedule = (localStr: string): string | null => {
    if (!localStr.trim()) return null;
    const withOffset =
      localStr.includes("Z") || localStr.includes("-03:00")
        ? localStr
        : `${localStr}:00-03:00`;
    const parsed = new Date(withOffset);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  };

  const handleSaveDraft = useCallback(async () => {
    if (!selectedJob) return;
    setBusyAction("save");
    try {
      const parsedPrice = parsePriceInput(priceText);
      const res = await fetch(
        `/api/videos/${encodeURIComponent(selectedJob.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim() || selectedJob.title,
            description,
            tags: parseTags(tagsText),
            affiliate_short_link: affiliateLink.trim() || null,
            sub_id: subId.trim() || null,
            price_min: parsedPrice,
            channel_name: channelName.trim() || selectedJob.channel_name,
            feedback_notes: feedbackNotes.trim() || null,
            scheduled_for: toIsoSchedule(scheduledFor),
          }),
        },
      );
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as {
          error?: string;
          message?: string;
        };
        throw new Error(
          errData.error ||
            errData.message ||
            "Erro ao salvar metadados no Notion.",
        );
      }
      localPriceOverridesRef.current[selectedJob.id] = parsedPrice;
      setPriceText(formatPriceInput(parsedPrice));
      setHasUnsavedChanges(false);
      await reloadJobs();
      pushToast({
        title: "Metadados atualizados",
        type: "success",
      });
    } catch (err) {
      pushToast({
        title: "Erro ao salvar",
        description: err instanceof Error ? err.message : "Erro inesperado.",
        type: "error",
      });
    } finally {
      setBusyAction(null);
    }
  }, [
    affiliateLink,
    channelName,
    description,
    feedbackNotes,
    priceText,
    pushToast,
    reloadJobs,
    scheduledFor,
    selectedJob,
    subId,
    tagsText,
    title,
  ]);

  const handleApprove = useCallback(async () => {
    if (!selectedJob) return;
    setBusyAction("approve");
    try {
      const parsedTags = parseTags(tagsText);
      const isoSchedule = toIsoSchedule(scheduledFor);
      const parsedPrice = parsePriceInput(priceText);

      const patchRes = await fetch(
        `/api/videos/${encodeURIComponent(selectedJob.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim() || selectedJob.title,
            description,
            tags: parsedTags,
            affiliate_short_link: affiliateLink.trim() || null,
            sub_id: subId.trim() || null,
            price_min: parsedPrice,
            channel_name: channelName.trim() || selectedJob.channel_name,
            feedback_notes: feedbackNotes.trim() || null,
            scheduled_for: isoSchedule,
          }),
        },
      );
      if (!patchRes.ok) {
        throw new Error("Erro ao gravar edições do vídeo no Notion.");
      }

      const res = await fetch("/api/n8n/trigger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "approve_video",
          payload: {
            job_id: selectedJob.id,
            title: title.trim() || selectedJob.title,
            description,
            tags: parsedTags,
            affiliate_short_link: affiliateLink.trim() || null,
            sub_id: subId.trim() || null,
            price_min: parsedPrice,
            channel_name: channelName.trim() || selectedJob.channel_name,
            scheduled_for: isoSchedule,
          },
        }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Falha ao aprovar item");

      localPriceOverridesRef.current[selectedJob.id] = parsedPrice;
      setHasUnsavedChanges(false);
      await reloadJobs();
      pushToast({
        title: scheduledFor ? "Aprovado e agendado!" : "Aprovado e publicado!",
        description: data.message,
        type: "success",
      });
    } catch (err) {
      pushToast({
        title: "Erro na aprovação",
        description: err instanceof Error ? err.message : "Tente novamente.",
        type: "error",
      });
    } finally {
      setBusyAction(null);
    }
  }, [
    affiliateLink,
    channelName,
    description,
    feedbackNotes,
    priceText,
    pushToast,
    reloadJobs,
    scheduledFor,
    selectedJob,
    subId,
    tagsText,
    title,
  ]);

  const handleRegenerate = useCallback(async () => {
    if (!selectedJob) return;
    if (feedbackNotes.trim().length < 3) {
      feedbackInputRef.current?.focus();
      pushToast({
        title: "Preencha as anotações para refazer",
        description:
          "Informe o ajuste desejado no campo Feedback antes de reenviar.",
        type: "error",
      });
      return;
    }

    setBusyAction("regenerate");
    try {
      const res = await fetch("/api/n8n/trigger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "regenerate_video",
          payload: {
            job_id: selectedJob.id,
            feedback_notes: feedbackNotes.trim(),
          },
        }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Falha ao solicitar refação");

      await reloadJobs();
      pushToast({
        title: "Reenviado para renderização",
        description: data.message,
        type: "info",
      });
    } catch (err) {
      pushToast({
        title: "Erro ao refazer",
        description: err instanceof Error ? err.message : "Tente novamente.",
        type: "error",
      });
    } finally {
      setBusyAction(null);
    }
  }, [feedbackNotes, pushToast, reloadJobs, selectedJob]);

  const handleReject = useCallback(async () => {
    if (!selectedJob) return;
    const removedId = selectedJob.id;
    const currentIndex = filteredJobs.findIndex((j) => j.id === removedId);
    const remainingInFilter = filteredJobs.filter((j) => j.id !== removedId);
    const nextInFilter =
      remainingInFilter[currentIndex] ??
      remainingInFilter[currentIndex - 1] ??
      remainingInFilter[0] ??
      null;

    setBusyAction("reject");
    try {
      const res = await fetch(
        `/api/videos/${encodeURIComponent(removedId)}`,
        {
          method: "DELETE",
        },
      );
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        message?: string;
      };
      if (!res.ok) {
        throw new Error(
          data.error ||
            data.message ||
            `Falha ao descartar item (HTTP ${res.status})`,
        );
      }

      setJobs((prev) => prev.filter((j) => j.id !== removedId));
      setSelectedId(nextInFilter?.id ?? null);
      if (!nextInFilter) {
        setMobileView("list");
      }
      await refreshSummary();
      pushToast({
        title: "Vídeo descartado",
        description: "Item movido para a lixeira do Notion.",
        type: "info",
      });
    } catch (err) {
      pushToast({
        title: "Erro ao descartar",
        description: err instanceof Error ? err.message : "Tente novamente.",
        type: "error",
      });
    } finally {
      setBusyAction(null);
    }
  }, [filteredJobs, pushToast, refreshSummary, selectedJob]);

  // Atalhos de teclado: A (aprovar), R (refazer), Espaço (play/pause), ↑/↓ (navegar)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const activeEl = document.activeElement as HTMLElement | null;
      const tag = activeEl?.tagName ?? "";
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        activeEl?.isContentEditable
      ) {
        return;
      }

      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (filteredJobs.length === 0) return;
        e.preventDefault();
        const currentIdx = filteredJobs.findIndex(
          (j) => j.id === selectedJob?.id,
        );
        const delta = e.key === "ArrowDown" ? 1 : -1;
        const nextIdx =
          currentIdx === -1
            ? 0
            : (currentIdx + delta + filteredJobs.length) % filteredJobs.length;
        setSelectedId(filteredJobs[nextIdx].id);
        return;
      }

      if (!selectedJob) return;

      if (e.code === "Space" || e.key === " ") {
        e.preventDefault();
        setPlayToggleSignal((n) => n + 1);
        return;
      }

      if (busyAction !== null) return;

      const lower = e.key.toLowerCase();
      if (lower === "a") {
        e.preventDefault();
        void handleApprove();
      } else if (lower === "r") {
        e.preventDefault();
        void handleRegenerate();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    busyAction,
    filteredJobs,
    handleApprove,
    handleRegenerate,
    selectedJob,
  ]);

  const handleCopy = async (value: string, label: string) => {
    if (!value) return;
    const copied = await copyTextToClipboard(value);
    if (copied) {
      pushToast({ title: `${label} copiado`, type: "success" });
    } else {
      pushToast({ title: "Erro ao copiar", type: "error" });
    }
  };

  const handleDownloadPhoto = async (photoUrl: string) => {
    if (!photoUrl) return;
    setDownloadingPhoto(true);
    try {
      const response = await fetch(photoUrl, { mode: "cors" });
      if (!response.ok) throw new Error("Falha ao baixar imagem");
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      const baseName = (subId || selectedJob?.sub_id || "produto")
        .replace(/[^a-zA-Z0-9_-]/g, "");
      const ext = blob.type.includes("png")
        ? "png"
        : blob.type.includes("webp")
          ? "webp"
          : "jpg";
      anchor.href = objectUrl;
      anchor.download = `${baseName || "produto"}.${ext}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);
      pushToast({ title: "Foto baixada", type: "success" });
    } catch {
      window.open(photoUrl, "_blank", "noopener,noreferrer");
      pushToast({
        title: "Foto aberta em nova aba",
        description: "Salve a imagem diretamente pelo navegador.",
        type: "info",
      });
    } finally {
      setDownloadingPhoto(false);
    }
  };

  const handleMp4FileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !selectedJob) return;

    const isMp4 =
      file.name.toLowerCase().endsWith(".mp4") ||
      file.type.toLowerCase() === "video/mp4";
    if (!isMp4) {
      pushToast({
        title: "Formato inválido",
        description: "Selecione um arquivo .mp4 gerado no Google Flow.",
        type: "error",
      });
      return;
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      pushToast({
        title: "Arquivo muito grande",
        description: "O vídeo .mp4 deve ter no máximo 100 MB.",
        type: "error",
      });
      return;
    }

    setUploadingMp4(true);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("notionPageId", selectedJob.id);
      form.append("subId", (subId || selectedJob.sub_id || "").trim());

      const res = await fetch("/api/videos/upload", {
        method: "POST",
        body: form,
      });
      const data = (await res.json()) as {
        videoUrl?: string;
        job?: VideoJob | null;
        error?: string;
        detail?: string;
      };

      if (!res.ok || !data.videoUrl) {
        throw new Error(
          [data.error, data.detail].filter(Boolean).join(" — ") ||
            "Falha ao subir MP4 do Flow.",
        );
      }

      const nextVideoUrl = data.videoUrl;
      setJobs((prev) =>
        prev.map((j) =>
          j.id === selectedJob.id
            ? {
                ...(data.job ?? j),
                video_url: nextVideoUrl,
              }
            : j,
        ),
      );
      await refreshSummary();

      pushToast({
        title: "MP4 do Google Flow enviado!",
        description: "URL Midia atualizada no Notion e player pronto.",
        type: "success",
      });
    } catch (err) {
      pushToast({
        title: "Erro no upload do MP4",
        description: err instanceof Error ? err.message : "Tente novamente.",
        type: "error",
      });
    } finally {
      setUploadingMp4(false);
    }
  };

  const handleFinalizeVideo = async () => {
    if (!selectedJob) return;

    let targetSubId = (subId || selectedJob.sub_id || "").trim();
    if (!targetSubId && selectedJob.video_url) {
      const match = selectedJob.video_url
        .split("?")[0]
        .match(/\/([^/]+)\.mp4$/i);
      if (match?.[1]) {
        targetSubId = decodeURIComponent(match[1]);
      }
    }

    if (!targetSubId) {
      pushToast({
        title: "SubID ausente",
        description: "Preencha o campo SubID antes de aplicar voz e legendas.",
        type: "error",
      });
      return;
    }

    const hasOverride = Object.prototype.hasOwnProperty.call(
      localPriceOverridesRef.current,
      selectedJob.id,
    );
    const effectivePrice =
      parsePriceInput(priceText) ??
      (hasOverride ? localPriceOverridesRef.current[selectedJob.id] : null) ??
      selectedJob.price_min ??
      selectedJob.product?.price_min ??
      null;

    setFinalizingVideo(true);
    try {
      const res = await fetch("/api/videos/finalize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subId: targetSubId,
          roteiro: description.trim(),
          priceMin: effectivePrice,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        videoUrl?: string;
        video_url?: string;
        url?: string;
        error?: string;
        detail?: string;
        message?: string;
      };

      if (!res.ok) {
        throw new Error(
          data.detail ||
            data.error ||
            data.message ||
            `Falha ao finalizar vídeo (HTTP ${res.status})`,
        );
      }

      const rawBaseUrl =
        data.videoUrl ||
        data.video_url ||
        data.url ||
        selectedJob.video_url ||
        `https://n8n.mirau.com.br/videos/${encodeURIComponent(targetSubId)}.mp4`;
      const cleanBase = rawBaseUrl.split("?")[0];
      const bustedUrl = `${cleanBase}?v=${Date.now()}`;

      setJobs((prev) =>
        prev.map((j) =>
          j.id === selectedJob.id ? { ...j, video_url: bustedUrl } : j,
        ),
      );

      pushToast({
        title: "Voz e legendas aplicadas!",
        description: "Player atualizado com a nova versão do vídeo.",
        type: "success",
      });
    } catch (err) {
      pushToast({
        title: "Erro ao finalizar vídeo",
        description: err instanceof Error ? err.message : "Tente novamente.",
        type: "error",
      });
    } finally {
      setFinalizingVideo(false);
    }
  };

  const selectedMediaUrl =
    selectedJob?.video_url ??
    selectedJob?.thumbnail_url ??
    selectedJob?.product?.image_url ??
    null;
  const selectedHasMp4 = isMp4VideoUrl(selectedJob?.video_url);
  const cleanVideoBaseUrl = selectedJob?.video_url?.split("?")[0] ?? "";
  const mp4DownloadHref = cleanVideoBaseUrl
    ? `/api/videos/download?url=${encodeURIComponent(cleanVideoBaseUrl)}&filename=${encodeURIComponent(
        (subId || selectedJob?.sub_id || selectedJob?.title || "video").trim(),
      )}`
    : null;
  const cleanedFlowPrompt = cleanFlowPrompt(feedbackNotes);

  const channelOptions = useMemo(() => {
    const names = channels.map((c) => c.name);
    if (channelName && !names.includes(channelName)) {
      return [channelName, ...names];
    }
    return names;
  }, [channels, channelName]);

  return (
    <div className="space-y-4 min-w-0 max-w-full overflow-x-hidden">
      {/* Header + Abas de Filtro */}
      <div className="flex flex-wrap items-start justify-between gap-3 min-w-0">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-[#F4F4F5]">
            Aprovações
            <span
              aria-hidden="true"
              className="inline-block ml-1.5 h-2 w-2 rounded-full bg-gradient-to-tr from-[#7c3aed] via-[#ec4899] to-[#fb923c]"
            />
          </h1>
          <p className="mt-0.5 text-xs text-[#A1A1AA]">
            Estúdio Split-Pane Human-in-the-Loop · revise mídia 9:16, SEO e SubID
          </p>
        </div>

        <div className="flex flex-col items-start sm:items-end gap-2 min-w-0 max-w-full">
          <div className="flex flex-wrap items-center gap-2 max-w-full">
            {/* Filtro de mídia */}
            <div className="inline-flex items-center gap-0.5 rounded-lg border border-white/[0.08] bg-[#0c0c13]/82 p-0.5">
              {[
                { value: "all" as const, label: "Todos" },
                { value: "video" as const, label: "Vídeos" },
                { value: "imagem" as const, label: "Imagens" },
              ].map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => {
                    setMediaFilter(tab.value);
                    setMobileView("list");
                  }}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                    mediaFilter === tab.value
                      ? "bg-[#181822] text-[#F4F4F5]"
                      : "text-[#71717A] hover:text-[#E4E4E7]",
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="hidden xl:flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0c0c13]/82 px-2.5 py-1 text-[11px] text-[#71717A]">
              <Keyboard className="h-3.5 w-3.5" />
              <span className="font-mono">
                ↑↓ Navegar · Espaço Play · A Aprovar · R Refazer
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 max-w-full">
            {FILTER_OPTIONS.map((opt) => {
              const scopedJobs =
                mediaFilter === "all"
                  ? jobs
                  : jobs.filter((j) => (j.media_type ?? "video") === mediaFilter);
              const count =
                opt.value === "all"
                  ? scopedJobs.length
                  : opt.value === "rendering"
                    ? scopedJobs.filter(
                        (j) => j.status === "rendering" || j.status === "queued",
                      ).length
                    : scopedJobs.filter((j) => j.status === opt.value).length;

              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setStatusFilter(opt.value);
                    setMobileView("list");
                  }}
                  className={cn(
                    "rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
                    statusFilter === opt.value
                      ? "border-fuchsia-500/35 bg-[#14141d] text-[#F4F4F5]"
                      : "border-white/[0.08] bg-[#0c0c13]/82 text-[#71717A] hover:border-fuchsia-500/25 hover:text-[#E4E4E7]",
                  )}
                >
                  {opt.label}{" "}
                  <span className="ml-1 font-mono text-[10px] opacity-80">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Layout Split-Pane (Desktop) / Master-Detail (Mobile) */}
      <div className="flex flex-col lg:flex-row gap-5 items-start min-w-0 max-w-full">
        {/* Coluna Esquerda (320px): Lista da Fila */}
        <div
          className={cn(
            "w-full lg:w-[320px] min-w-0 shrink-0 rounded-xl border border-white/[0.08] bg-[#0c0c13]/82 overflow-hidden",
            mobileView === "detail" ? "hidden lg:block" : "block",
          )}
        >
          <div className="flex items-center justify-between border-b border-white/[0.06] px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <Clapperboard className="h-3.5 w-3.5 text-fuchsia-400" />
              <h2 className="text-xs font-medium uppercase tracking-wider text-[#A1A1AA]">
                Fila ({filteredJobs.length})
              </h2>
            </div>
          </div>

          <div
            className="p-2 space-y-1.5 max-h-[680px] overflow-y-auto"
            style={{ contain: "layout style" }}
          >
            {filteredJobs.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-2">
                <p className="text-xs font-medium text-[#E4E4E7]">
                  {jobs.length === 0
                    ? "Nenhum vídeo ou post na fila ainda."
                    : "Nenhum item neste status."}
                </p>
                <p className="text-[11px] text-[#71717A]">
                  {jobs.length === 0
                    ? "Dispare uma criação em Ofertas do Dia ou configure NOTION_DB_VIDEOS_ID."
                    : "Alterne as abas acima para ver outros jobs."}
                </p>
                <Link href="/radar" className="inline-block pt-1">
                  <Button variant="secondary" size="sm">
                    Ir para Ofertas
                    <ArrowRight className="h-3 w-3" />
                  </Button>
                </Link>
              </div>
            ) : (
              filteredJobs.map((job) => {
                const badge = STATUS_BADGE[job.status];
                const active = selectedJob?.id === job.id;
                const displayChannel =
                  job.channel?.name ?? job.channel_name ?? "Canal";
                const isIg =
                  job.channel?.platform === "instagram" ||
                  displayChannel.toLowerCase().includes("instagram");

                return (
                  <button
                    key={job.id}
                    type="button"
                    onClick={() => handleSelectJob(job.id)}
                    className={cn(
                      "w-full text-left rounded-lg border p-3 transition-colors space-y-2",
                      active
                        ? "border-fuchsia-500/35 bg-[#14141d]"
                        : "border-white/[0.06] bg-[#09090d] hover:border-fuchsia-500/25",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[11px] text-[#A1A1AA] truncate">
                        {isIg ? (
                          <Instagram className="h-3.5 w-3.5 text-pink-400 shrink-0" />
                        ) : (
                          <Youtube className="h-3.5 w-3.5 text-red-400 shrink-0" />
                        )}
                        <span className="truncate">{displayChannel}</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Badge
                          variant={
                            job.media_type === "imagem" ? "default" : "muted"
                          }
                          className="text-[10px] px-1.5 py-0"
                        >
                          {job.media_type === "imagem" ? (
                            <ImageIcon className="h-2.5 w-2.5" />
                          ) : (
                            <Video className="h-2.5 w-2.5" />
                          )}
                          {job.media_type === "imagem" ? "Img" : "9:16"}
                        </Badge>
                        <Badge variant={badge.variant}>{badge.label}</Badge>
                      </div>
                    </div>

                    <p className="text-xs font-medium text-[#F4F4F5] line-clamp-2 leading-snug">
                      {job.title}
                    </p>

                    <div className="flex items-center justify-between text-[10px] font-mono text-[#71717A]">
                      <span>{job.sub_id ?? job.template_name}</span>
                      {job.product ? (
                        <span className="text-[#10B981] font-semibold">
                          +{formatBRL(job.product.estimated_profit)}
                        </span>
                      ) : (
                        <span>{formatDateBR(job.created_at)}</span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Coluna Direita: Estúdio de Revisão */}
        <div
          className={cn(
            "flex-1 min-w-0 w-full max-w-full rounded-xl border border-white/[0.08] bg-[#0c0c13]/82 overflow-hidden flex-col",
            mobileView === "list" ? "hidden lg:flex" : "flex",
          )}
        >
          {/* Barra fixa de retorno no Mobile Master-Detail */}
          <div className="sticky top-0 z-20 flex lg:hidden items-center justify-between gap-2 border-b border-white/[0.08] bg-[#0c0c13]/95 px-3.5 py-2.5">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setMobileView("list")}
              className="gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Voltar para a Fila
            </Button>

            {selectedJob ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void handleSaveDraft()}
                disabled={busyAction !== null}
              >
                <Save className="h-3.5 w-3.5" />
                Salvar rascunho
              </Button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-3.5 sm:px-5 py-3">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-sm font-semibold text-[#F4F4F5]">
                Estúdio de Revisão
              </h2>
              {selectedJob ? (
                <>
                  <Badge variant={STATUS_BADGE[selectedJob.status].variant}>
                    {STATUS_BADGE[selectedJob.status].label}
                  </Badge>
                  {selectedJob.sub_id ? (
                    <span className="font-mono text-[11px] text-[#71717A]">
                      {selectedJob.sub_id}
                    </span>
                  ) : null}
                  {hasUnsavedChanges ? (
                    <span className="rounded bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                      Não salvo
                    </span>
                  ) : null}
                </>
              ) : null}
            </div>

            {selectedJob ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void handleSaveDraft()}
                disabled={busyAction !== null}
              >
                <Save className="h-3.5 w-3.5" />
                Salvar rascunho
              </Button>
            ) : null}
          </div>

          {!selectedJob ? (
            <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
              <CheckCircle2 className="h-8 w-8 text-[#10B981]/80 mb-3" />
              <p className="text-sm font-medium text-[#F4F4F5]">
                Nenhum item selecionado para revisão
              </p>
              <p className="mt-1 text-xs text-[#71717A] max-w-sm">
                Selecione um item na coluna à esquerda ou gere um novo vídeo ou
                post na tela Ofertas do Dia.
              </p>
              <Link href="/radar" className="mt-4">
                <Button variant="primary" size="sm">
                  Explorar Ofertas do Dia
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 sm:gap-6 p-3.5 sm:p-5 min-w-0">
                {/* Preview Vertical 9:16 + Fluxo Híbrido Google Flow */}
                <div className="xl:col-span-5 min-w-0 flex flex-col items-center space-y-3">
                  <input
                    ref={mp4InputRef}
                    type="file"
                    accept="video/mp4,.mp4"
                    className="hidden"
                    onChange={(e) => void handleMp4FileChange(e)}
                  />

                  {selectedJob.media_type === "imagem" ? (
                    <ImagePostPreview
                      imageUrl={
                        selectedJob.post_image_url ??
                        selectedJob.thumbnail_url ??
                        selectedJob.video_url
                      }
                      title={title || selectedJob.title}
                      templateName={selectedJob.template_name}
                      status={selectedJob.status}
                      subId={subId || selectedJob.sub_id}
                    />
                  ) : selectedHasMp4 ? (
                    <>
                      <VerticalVideoPlayer
                        videoUrl={selectedJob.video_url}
                        thumbnailUrl={selectedJob.thumbnail_url}
                        title={title || selectedJob.title}
                        templateName={selectedJob.template_name}
                        status={selectedJob.status}
                        subId={subId || selectedJob.sub_id}
                        product={selectedJob.product}
                        playToggleSignal={playToggleSignal}
                        updatedAt={selectedJob.updated_at}
                        downloadHref={mp4DownloadHref}
                      />
                      {selectedJob.video_url ? (
                        <p className="w-full max-w-[290px] text-[11px] font-mono text-[#71717A] text-center break-all">
                          {selectedJob.video_url}
                        </p>
                      ) : null}
                      <div className="w-full max-w-[290px] space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={uploadingMp4 || finalizingVideo}
                            onClick={() => mp4InputRef.current?.click()}
                            className="w-full"
                          >
                            {uploadingMp4 ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                            ) : (
                              <Upload className="h-3.5 w-3.5 shrink-0" />
                            )}
                            <span className="truncate">
                              {uploadingMp4
                                ? "Enviando MP4..."
                                : "Substituir MP4 do Flow"}
                            </span>
                          </Button>

                          {mp4DownloadHref ? (
                            <a
                              href={mp4DownloadHref}
                              download
                              className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.07] bg-[#121218]/90 px-3 text-xs font-medium text-[#E4E4E7] hover:border-fuchsia-500/30 hover:bg-[#181822] hover:text-[#F4F4F5] transition-colors"
                            >
                              <Download className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">
                                Baixar Vídeo (MP4)
                              </span>
                            </a>
                          ) : null}
                        </div>

                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          disabled={finalizingVideo || uploadingMp4}
                          onClick={() => void handleFinalizeVideo()}
                          className="w-full"
                        >
                          {finalizingVideo ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5" />
                          )}
                          {finalizingVideo
                            ? "Gerando voz e legendas..."
                            : "Aplicar Voz + Legendas + Preço"}
                        </Button>
                      </div>
                    </>
                  ) : (
                    <div className="w-full max-w-[290px] space-y-2.5">
                      <div className="relative mx-auto w-full overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0A0A0B] shadow-cockpit aspect-[9/16]">
                        <ProductImage
                          src={selectedMediaUrl}
                          alt={title || selectedJob.title}
                          className="object-contain bg-[#0A0A0B]"
                          fallbackLabel="Foto do produto"
                        />

                        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 pointer-events-none">
                          <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-black/80 backdrop-blur px-2 py-0.5 text-[10px] font-medium text-amber-300">
                            <Clock className="h-3 w-3 shrink-0" />
                            Aguardando vídeo do Google Flow
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        {selectedMediaUrl ? (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={downloadingPhoto}
                            onClick={() =>
                              void handleDownloadPhoto(selectedMediaUrl)
                            }
                          >
                            {downloadingPhoto ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Download className="h-3.5 w-3.5" />
                            )}
                            Baixar Foto
                          </Button>
                        ) : null}

                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          disabled={uploadingMp4}
                          onClick={() => mp4InputRef.current?.click()}
                          className={selectedMediaUrl ? "" : "col-span-2"}
                        >
                          {uploadingMp4 ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Upload className="h-3.5 w-3.5" />
                          )}
                          {uploadingMp4
                            ? "Enviando MP4..."
                            : "Subir MP4 do Flow"}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Painel de Metadados */}
                <div className="xl:col-span-7 min-w-0 space-y-3.5">
                  {/* Caixa dedicada: Prompt Google Flow (Notas Refacao) */}
                  <div className="rounded-xl border border-white/[0.10] bg-[#0A0A0B] p-3.5 space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Sparkles className="h-3.5 w-3.5 text-[#F97316] shrink-0" />
                        <span className="text-xs font-semibold text-[#F4F4F5]">
                          Prompt Google Flow
                        </span>
                        <span className="rounded border border-white/[0.08] bg-[#18181B] px-1.5 py-0.5 font-mono text-[10px] text-[#71717A] shrink-0">
                          Notas Refacao
                        </span>
                      </div>

                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="h-7 px-2.5 text-xs shrink-0"
                        disabled={!cleanedFlowPrompt}
                        onClick={() =>
                          void handleCopy(
                            cleanedFlowPrompt,
                            "Prompt Google Flow",
                          )
                        }
                      >
                        <Copy className="h-3 w-3" />
                        Copiar Prompt
                      </Button>
                    </div>

                    <p className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-[#E4E4E7] rounded-lg border border-white/[0.06] bg-[#111113] p-2.5 min-h-[52px]">
                      {cleanedFlowPrompt ||
                        "Nenhum prompt gravado em Notas Refacao ainda."}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="job-title"
                      className="text-xs font-medium text-[#A1A1AA]"
                    >
                      Título / Gancho
                    </label>
                    <Input
                      id="job-title"
                      value={title}
                      onChange={(e) => {
                        setTitle(e.target.value);
                        setHasUnsavedChanges(true);
                      }}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="job-desc"
                      className="text-xs font-medium text-[#A1A1AA]"
                    >
                      Descrição / Copy
                    </label>
                    <Textarea
                      id="job-desc"
                      rows={4}
                      value={description}
                      onChange={(e) => {
                        setDescription(e.target.value);
                        setHasUnsavedChanges(true);
                      }}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="job-tags"
                      className="text-xs font-medium text-[#A1A1AA]"
                    >
                      Hashtags
                    </label>
                    <Input
                      id="job-tags"
                      value={tagsText}
                      onChange={(e) => {
                        setTagsText(e.target.value);
                        setHasUnsavedChanges(true);
                      }}
                      placeholder="#achadinhosshopee, #oferta, #shorts"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 min-w-0">
                    <div className="sm:col-span-2 space-y-1.5 min-w-0">
                      <label
                        htmlFor="job-aff"
                        className="text-xs font-medium text-[#A1A1AA]"
                      >
                        Link de Afiliado
                      </label>
                      <div className="flex gap-1.5 min-w-0">
                        <Input
                          id="job-aff"
                          value={affiliateLink}
                          onChange={(e) => {
                            setAffiliateLink(e.target.value);
                            setHasUnsavedChanges(true);
                          }}
                          className="min-w-0 font-mono text-xs text-[#10B981]"
                        />
                        <Button
                          type="button"
                          variant="secondary"
                          size="icon"
                          className="h-9 w-9 shrink-0"
                          onClick={() =>
                            void handleCopy(affiliateLink, "Link de afiliado")
                          }
                          title="Copiar link"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-1.5 min-w-0">
                      <label
                        htmlFor="job-subid"
                        className="text-xs font-medium text-[#A1A1AA]"
                      >
                        SubID (Notion)
                      </label>
                      <Input
                        id="job-subid"
                        value={subId}
                        onChange={(e) => {
                          setSubId(e.target.value);
                          setHasUnsavedChanges(true);
                        }}
                        className="font-mono text-xs text-[#F4F4F5]"
                      />
                    </div>

                    <div className="space-y-1.5 min-w-0">
                      <label
                        htmlFor="job-price"
                        className="text-xs font-medium text-[#A1A1AA]"
                      >
                        Preço (R$)
                      </label>
                      <Input
                        id="job-price"
                        type="text"
                        inputMode="decimal"
                        value={priceText}
                        onChange={(e) => {
                          setPriceText(e.target.value);
                          setHasUnsavedChanges(true);
                        }}
                        placeholder="Ex: 89,90"
                        className="font-mono text-xs text-[#10B981]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="job-channel"
                        className="text-xs font-medium text-[#A1A1AA]"
                      >
                        Canal de Destino
                      </label>
                      {channelOptions.length > 0 ? (
                        <Select
                          id="job-channel"
                          value={channelName}
                          onChange={(e) => {
                            setChannelName(e.target.value);
                            setHasUnsavedChanges(true);
                          }}
                        >
                          {channelOptions.map((name) => (
                            <option key={name} value={name}>
                              {name}
                            </option>
                          ))}
                        </Select>
                      ) : (
                        <Input
                          id="job-channel"
                          value={channelName}
                          onChange={(e) => {
                            setChannelName(e.target.value);
                            setHasUnsavedChanges(true);
                          }}
                          placeholder="Nome do canal"
                        />
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="job-schedule"
                        className="text-xs font-medium text-[#A1A1AA] flex items-center gap-1.5"
                      >
                        <CalendarClock className="h-3.5 w-3.5 text-[#71717A]" />
                        Agendamento
                      </label>
                      <Input
                        id="job-schedule"
                        type="datetime-local"
                        value={scheduledFor}
                        onChange={(e) => {
                          setScheduledFor(e.target.value);
                          setHasUnsavedChanges(true);
                        }}
                        className="font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="job-feedback"
                      className="text-xs font-medium text-[#A1A1AA]"
                    >
                      Feedback / Observações para Refazer
                    </label>
                    <Textarea
                      ref={feedbackInputRef}
                      id="job-feedback"
                      rows={2}
                      value={feedbackNotes}
                      onChange={(e) => {
                        setFeedbackNotes(e.target.value);
                        setHasUnsavedChanges(true);
                      }}
                      placeholder="Ex: Ajustar gancho inicial e corrigir legenda do preço"
                    />
                  </div>
                </div>
              </div>

              {/* Barra de Decisão Fixa */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-white/[0.06] bg-[#09090d]/85 px-3.5 sm:px-5 py-3.5">
                <div className="flex flex-wrap items-center gap-2.5 flex-1">
                  <Button
                    variant="primary"
                    onClick={() => void handleApprove()}
                    disabled={busyAction !== null}
                  >
                    {busyAction === "approve" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    Aprovar e Postar
                    <kbd className="ml-1 rounded bg-black/20 px-1.5 py-0.5 font-mono text-[10px]">
                      A
                    </kbd>
                  </Button>

                  <Button
                    variant="danger"
                    onClick={() => void handleRegenerate()}
                    disabled={busyAction !== null}
                  >
                    {busyAction === "regenerate" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <RotateCcw className="h-4 w-4" />
                    )}
                    Refazer
                    <kbd className="ml-1 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px]">
                      R
                    </kbd>
                  </Button>
                </div>

                <Button
                  variant="ghost"
                  onClick={() => void handleReject()}
                  disabled={busyAction !== null}
                  className="text-[#71717A] hover:text-[#F4F4F5]"
                >
                  {busyAction === "reject" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                  Descartar
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
