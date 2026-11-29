"use client";

import React, { useState } from "react";
import { Clapperboard, Loader2, Sparkles } from "lucide-react";
import { useOps } from "@/components/layout/OpsContext";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { formatBRL, formatPercent } from "@/lib/utils";
import type { ShopeeProduct } from "@/types";

const TEMPLATES = [
  "Oferta Relâmpago",
  "Achadinho Problema-Solução",
  "Review Rápido",
];

interface GenerateVideoModalProps {
  product: ShopeeProduct | null;
  onClose: () => void;
  onSuccess?: () => void;
}

export function GenerateVideoModal({
  product,
  onClose,
  onSuccess,
}: GenerateVideoModalProps) {
  const { refreshSummary } = useOps();
  const { pushToast } = useToast();

  const [targetChannel, setTargetChannel] = useState<
    "youtube" | "instagram" | "both"
  >("both");
  const [format, setFormat] = useState("Short/Reel 9:16");
  const [templateName, setTemplateName] = useState(TEMPLATES[0]);
  const [extraInstruction, setExtraInstruction] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product) return;

    setSubmitting(true);
    try {
      const res = await fetch("/api/n8n/trigger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate_video",
          payload: {
            product_item_id: product.item_id,
            notion_page_id: product.notion_page_id,
            target_channel: targetChannel,
            format,
            template_name: templateName,
            extra_instruction: extraInstruction.trim() || undefined,
          },
        }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? "Erro ao disparar geração de vídeo");
      }

      await refreshSummary();
      pushToast({
        title: "Geração de vídeo iniciada",
        description:
          data.message ?? "Produto enviado para a fila de renderização.",
        type: "success",
      });
      setExtraInstruction("");
      onSuccess?.();
      onClose();
    } catch (err) {
      pushToast({
        title: "Falha ao gerar vídeo",
        description: err instanceof Error ? err.message : "Tente novamente.",
        type: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={Boolean(product)}
      onClose={onClose}
      title="Gerar Vídeo Shopee"
      subtitle="Configure canal, formato e roteiro para disparar o workflow no n8n"
    >
      {product ? (
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Resumo do produto */}
          <div className="rounded-xl border border-white/[0.08] bg-[#0A0A0B] p-3">
            <p className="text-xs font-medium text-[#F4F4F5] line-clamp-2">
              {product.product_name}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs font-mono">
              <span className="text-[#A1A1AA]">
                Preço: {formatBRL(product.price_min)}
              </span>
              <span className="text-[#A1A1AA]">
                Comissão: {formatPercent(product.commission_rate)}
              </span>
              <span className="font-semibold text-[#10B981]">
                Lucro est.: {formatBRL(product.estimated_profit)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="gen-channel"
                className="text-xs font-medium text-[#A1A1AA]"
              >
                Canal de Destino
              </label>
              <Select
                id="gen-channel"
                value={targetChannel}
                onChange={(e) =>
                  setTargetChannel(
                    e.target.value as "youtube" | "instagram" | "both",
                  )
                }
              >
                <option value="both">Ambos (YouTube + Instagram)</option>
                <option value="youtube">YouTube Shorts</option>
                <option value="instagram">Instagram Reels</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="gen-format"
                className="text-xs font-medium text-[#A1A1AA]"
              >
                Formato
              </label>
              <Select
                id="gen-format"
                value={format}
                onChange={(e) => setFormat(e.target.value)}
              >
                <option value="Short/Reel 9:16">Short / Reel 9:16</option>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="gen-template"
              className="text-xs font-medium text-[#A1A1AA]"
            >
              Template de Roteiro
            </label>
            <Select
              id="gen-template"
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
            >
              {TEMPLATES.map((tpl) => (
                <option key={tpl} value={tpl}>
                  {tpl}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="gen-instruction"
              className="text-xs font-medium text-[#A1A1AA] flex items-center gap-1.5"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#A1A1AA]" />
              Instrução extra (opcional)
            </label>
            <Textarea
              id="gen-instruction"
              value={extraInstruction}
              onChange={(e) => setExtraInstruction(e.target.value)}
              placeholder="Ex: Destacar o cupom de desconto nos 3 primeiros segundos e usar CTA para o link fixado."
              rows={3}
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/[0.08]">
            <Button
              type="button"
              variant="ghost"
              onClick={onClose}
              disabled={submitting}
            >
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Disparando...
                </>
              ) : (
                <>
                  <Clapperboard className="h-4 w-4" />
                  Confirmar e Gerar
                </>
              )}
            </Button>
          </div>
        </form>
      ) : null}
    </Modal>
  );
}
