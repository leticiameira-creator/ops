"use client";

import React, { useMemo, useState } from "react";
import {
  Instagram,
  Loader2,
  Mic,
  Pause,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Tv2,
  Users,
  Video,
  Youtube,
} from "lucide-react";
import { useOps } from "@/components/layout/OpsContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { cn, formatCompactNumber } from "@/lib/utils";
import type {
  Channel,
  ChannelPlatform,
  ChannelStatus,
  ChannelType,
} from "@/types";

const STATUS_MAP: Record<
  ChannelStatus,
  { label: string; variant: "emerald" | "warning" | "muted" }
> = {
  active: { label: "Ativo", variant: "emerald" },
  warning: { label: "Atenção", variant: "warning" },
  paused: { label: "Pausado", variant: "muted" },
};

const TYPE_MAP: Record<ChannelType, string> = {
  shopee_offers: "Ofertas Shopee",
  curiosities: "Curiosidades",
};

// Meta recomendada de cadência diária por canal (2 a 3 vídeos/dia = ~18/semana)
const WEEKLY_CADENCE_TARGET = 18;

interface ChannelFormState {
  name: string;
  platform: ChannelPlatform;
  channel_type: ChannelType;
  handle: string;
  followers_count: string;
  status: ChannelStatus;
  default_voice: string;
}

const EMPTY_FORM: ChannelFormState = {
  name: "",
  platform: "youtube",
  channel_type: "shopee_offers",
  handle: "@",
  followers_count: "0",
  status: "active",
  default_voice: "pt-BR-AntonioNeural",
};

export function ChannelsView({
  initialChannels,
}: {
  initialChannels: Channel[];
}) {
  const { refreshSummary } = useOps();
  const { pushToast } = useToast();

  const [channels, setChannels] = useState<Channel[]>(initialChannels);
  const [typeFilter, setTypeFilter] = useState<"all" | ChannelType>("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingChannel, setEditingChannel] = useState<Channel | null>(null);
  const [form, setForm] = useState<ChannelFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const visibleChannels = useMemo(() => {
    if (typeFilter === "all") return channels;
    return channels.filter((c) => c.channel_type === typeFilter);
  }, [channels, typeFilter]);

  const reloadChannels = async () => {
    const res = await fetch("/api/channels", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { channels: Channel[] };
      setChannels(data.channels);
    }
    await refreshSummary();
  };

  const openCreateModal = () => {
    setEditingChannel(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (channel: Channel) => {
    setEditingChannel(channel);
    setForm({
      name: channel.name,
      platform: channel.platform,
      channel_type: channel.channel_type,
      handle: channel.handle,
      followers_count: String(channel.followers_count),
      status: channel.status,
      default_voice: channel.default_voice ?? "",
    });
    setModalOpen(true);
  };

  const handleToggleStatus = async (channel: Channel) => {
    const nextStatus: ChannelStatus =
      channel.status === "active" ? "paused" : "active";
    setTogglingId(channel.id);
    try {
      const res = await fetch("/api/channels", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: channel.id, status: nextStatus }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? "Não foi possível alterar status.");
      }
      await reloadChannels();
      pushToast({
        title:
          nextStatus === "active"
            ? `${channel.name} ativado`
            : `${channel.name} pausado`,
        type: "info",
      });
    } catch (err) {
      pushToast({
        title: "Falha ao atualizar status",
        description: err instanceof Error ? err.message : "Tente novamente.",
        type: "error",
      });
    } finally {
      setTogglingId(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        platform: form.platform,
        channel_type: form.channel_type,
        handle: form.handle.trim(),
        followers_count: Number(form.followers_count) || 0,
        status: form.status,
        default_voice: form.default_voice.trim() || null,
      };

      const res = editingChannel
        ? await fetch("/api/channels", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: editingChannel.id, ...payload }),
          })
        : await fetch("/api/channels", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });

      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? "Erro ao salvar canal");
      }

      await reloadChannels();
      setModalOpen(false);
      pushToast({
        title: editingChannel ? "Canal atualizado" : "Canal cadastrado",
        description: `${payload.name} (${TYPE_MAP[payload.channel_type]})`,
        type: "success",
      });
    } catch (err) {
      pushToast({
        title: "Falha ao salvar canal",
        description: err instanceof Error ? err.message : "Verifique os campos.",
        type: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-[#F4F4F5]">
            Canais de Distribuição
            <span
              aria-hidden="true"
              className="inline-block ml-1.5 h-2 w-2 rounded-full bg-gradient-to-tr from-[#7c3aed] via-[#ec4899] to-[#fb923c]"
            />
          </h1>
          <p className="mt-0.5 text-xs text-[#A1A1AA]">
            Foco operacional em <strong className="text-[#F4F4F5]">Shopee Vídeo</strong>{" "}
            e <strong className="text-[#F4F4F5]">YouTube Shorts</strong> · meta
            de cadência:{" "}
            <span className="font-mono text-[#10B981]">2–3 vídeos/dia</span>{" "}
            por conta
          </p>
        </div>

        <Button variant="primary" size="sm" onClick={openCreateModal}>
          <Plus className="h-3.5 w-3.5" />
          Novo Canal
        </Button>
      </div>

      {/* Filtro por vertical */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0c0c13]/82 p-0.5">
          {[
            { value: "all" as const, label: "Todos os Canais" },
            { value: "shopee_offers" as const, label: "Ofertas Shopee" },
            { value: "curiosities" as const, label: "Curiosidades" },
          ].map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setTypeFilter(tab.value)}
              className={cn(
                "rounded-md px-3 py-1 text-xs font-medium transition-colors",
                typeFilter === tab.value
                  ? "bg-[#181822] text-[#F4F4F5]"
                  : "text-[#71717A] hover:text-[#E4E4E7]",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span className="font-mono text-xs text-[#71717A]">
          {visibleChannels.length} {visibleChannels.length === 1 ? "conta" : "contas"}
        </span>
      </div>

      {/* Lista / Grid de Canais */}
      {visibleChannels.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/[0.08] bg-[#0c0c13]/82 py-14 px-4 text-center space-y-2.5">
          <Tv2 className="mx-auto h-7 w-7 text-[#71717A]" />
          <p className="text-sm font-medium text-[#F4F4F5]">
            Nenhum canal conectado ainda.
          </p>
          <p className="mx-auto max-w-md text-xs text-[#71717A]">
            Cadastre sua primeira conta de YouTube Shorts / Instagram / Shopee
            Vídeo ou preencha <code className="font-mono text-[#E4E4E7]">NOTION_DB_CHANNELS_ID</code>{" "}
            no <code className="font-mono text-[#E4E4E7]">.env</code>.
          </p>
          <div className="pt-1">
            <Button variant="primary" size="sm" onClick={openCreateModal}>
              <Plus className="h-3.5 w-3.5" />
              Cadastrar Canal
            </Button>
          </div>
        </div>
      ) : (
        <div
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
          style={{ contain: "layout style" }}
        >
          {visibleChannels.map((channel) => {
            const health = STATUS_MAP[channel.status];
            const isCuriosity = channel.channel_type === "curiosities";
            const weeklyCount = channel.weekly_videos_count ?? 0;
            const dailyAvg = (weeklyCount / 7).toFixed(1).replace(".", ",");
            const quotaPct = Math.min(
              100,
              Math.round((weeklyCount / WEEKLY_CADENCE_TARGET) * 100),
            );

            return (
              <div
                key={channel.id}
                className="rounded-xl border border-white/[0.08] bg-[#0c0c13]/82 hover:border-fuchsia-500/30 transition-colors p-4 space-y-4"
              >
                {/* Cabeçalho */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={cn(
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#18181B]",
                        channel.platform === "youtube"
                          ? "text-red-400"
                          : "text-pink-400",
                      )}
                    >
                      {channel.platform === "youtube" ? (
                        <Youtube className="h-4 w-4" />
                      ) : (
                        <Instagram className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-[#F4F4F5] truncate">
                        {channel.name}
                      </h3>
                      <p className="font-mono text-xs text-[#71717A] truncate">
                        {channel.handle}
                      </p>
                    </div>
                  </div>

                  <Badge variant={health.variant}>{health.label}</Badge>
                </div>

                {/* Vertical & Plataforma */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant={isCuriosity ? "default" : "shopee"}>
                    {isCuriosity ? (
                      <Sparkles className="h-3 w-3" />
                    ) : (
                      <Tv2 className="h-3 w-3" />
                    )}
                    {TYPE_MAP[channel.channel_type]}
                  </Badge>
                  <Badge variant="muted" className="uppercase font-mono text-[10px]">
                    {channel.platform}
                  </Badge>
                </div>

                {/* Métricas + Meta Diária 2-3/dia */}
                <div className="rounded-lg border border-white/[0.08] bg-[#0A0A0B] p-3 space-y-2.5">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex items-center gap-2">
                      <Users className="h-3.5 w-3.5 text-[#71717A]" />
                      <div>
                        <p className="text-[10px] text-[#71717A]">
                          {channel.platform === "youtube"
                            ? "Inscritos"
                            : "Seguidores"}
                        </p>
                        <p className="text-sm font-semibold font-mono text-[#F4F4F5]">
                          {formatCompactNumber(channel.followers_count)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Video className="h-3.5 w-3.5 text-[#10B981]" />
                      <div>
                        <p className="text-[10px] text-[#71717A]">
                          Cadência (sem.)
                        </p>
                        <p className="text-sm font-semibold font-mono text-[#10B981]">
                          {weeklyCount}{" "}
                          <span className="text-[10px] font-normal text-[#71717A]">
                            ({dailyAvg}/dia)
                          </span>
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-mono text-[#71717A]">
                      <span>Meta diária: 2–3 vídeos/dia</span>
                      <span>{quotaPct}%</span>
                    </div>
                    <div className="h-1 w-full overflow-hidden rounded-full bg-[#18181B]">
                      <div
                        className="h-full rounded-full bg-[#10B981] transition-all"
                        style={{ width: `${quotaPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Rodapé + Ações */}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#71717A] truncate">
                    <Mic className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate font-mono">
                      {channel.default_voice ?? "Voz padrão"}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={togglingId === channel.id}
                      onClick={() => void handleToggleStatus(channel)}
                      title={
                        channel.status === "active"
                          ? "Pausar distribuição"
                          : "Ativar distribuição"
                      }
                    >
                      {togglingId === channel.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : channel.status === "active" ? (
                        <Pause className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3.5 w-3.5 text-[#10B981]" />
                      )}
                      {channel.status === "active" ? "Pausar" : "Ativar"}
                    </Button>

                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => openEditModal(channel)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Editar
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Criar / Editar Canal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingChannel ? "Editar Canal" : "Cadastrar Novo Canal"}
        subtitle="Defina plataforma, vertical (Ofertas Shopee ou Curiosidades) e status operacional"
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div className="space-y-1.5">
            <label
              htmlFor="ch-name"
              className="text-xs font-medium text-[#A1A1AA]"
            >
              Nome do Canal
            </label>
            <Input
              id="ch-name"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Ex: Achadinhos Express YT"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="ch-platform"
                className="text-xs font-medium text-[#A1A1AA]"
              >
                Plataforma
              </label>
              <Select
                id="ch-platform"
                value={form.platform}
                onChange={(e) =>
                  setForm({
                    ...form,
                    platform: e.target.value as ChannelPlatform,
                  })
                }
              >
                <option value="youtube">YouTube</option>
                <option value="instagram">Instagram</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ch-type"
                className="text-xs font-medium text-[#A1A1AA]"
              >
                Tipo de Operação
              </label>
              <Select
                id="ch-type"
                value={form.channel_type}
                onChange={(e) =>
                  setForm({
                    ...form,
                    channel_type: e.target.value as ChannelType,
                  })
                }
              >
                <option value="shopee_offers">Ofertas Shopee</option>
                <option value="curiosities">Curiosidades</option>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="ch-handle"
                className="text-xs font-medium text-[#A1A1AA]"
              >
                Handle (@)
              </label>
              <Input
                id="ch-handle"
                required
                value={form.handle}
                onChange={(e) => setForm({ ...form, handle: e.target.value })}
                placeholder="@achadinhosbr"
                className="font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ch-followers"
                className="text-xs font-medium text-[#A1A1AA]"
              >
                Inscritos / Seguidores
              </label>
              <Input
                id="ch-followers"
                type="number"
                min="0"
                value={form.followers_count}
                onChange={(e) =>
                  setForm({ ...form, followers_count: e.target.value })
                }
                className="font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="ch-status"
                className="text-xs font-medium text-[#A1A1AA]"
              >
                Status Operacional
              </label>
              <Select
                id="ch-status"
                value={form.status}
                onChange={(e) =>
                  setForm({
                    ...form,
                    status: e.target.value as ChannelStatus,
                  })
                }
              >
                <option value="active">Ativo</option>
                <option value="warning">Atenção</option>
                <option value="paused">Pausado</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="ch-voice"
                className="text-xs font-medium text-[#A1A1AA]"
              >
                Voz TTS Padrão
              </label>
              <Input
                id="ch-voice"
                value={form.default_voice}
                onChange={(e) =>
                  setForm({ ...form, default_voice: e.target.value })
                }
                placeholder="pt-BR-AntonioNeural"
                className="font-mono"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/[0.08]">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setModalOpen(false)}
              disabled={saving}
            >
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {editingChannel ? "Salvar Alterações" : "Criar Canal"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
