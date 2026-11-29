"use client";

import React, { useState } from "react";
import { ImagePlus, Loader2, Sparkles } from "lucide-react";
import { useOps } from "@/components/layout/OpsContext";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { formatBRL, formatPercent } from "@/lib/utils";
import type { ShopeeProduct } from "@/types";

const IMAGE_CHANNELS = [
  "Instagram Feed",
  "Instagram Stories",
  "Comunidade YouTube",
];

const IMAGE_FORMATS = [
  "Card 4:5 Feed",
  "Stories 9:16",
  "Foto Original + Legenda",
];

interface GenerateImagePostModalProps {
  product: ShopeeProduct | null;
  onClose: () => void;
  onSuccess?: () => void;
}

export function GenerateImagePostModal({
  product,
  onClose,
  onSuccess,
}: GenerateImagePostModalProps) {
  const { refreshSummary } = useOps();
  const { pushToast } = useToast();

  const [channel, setChannel] = useState(IMAGE_CHANNELS[0]);
  const [format, setFormat] = useState(IMAGE_FORMATS[0]);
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
          action: "generate_image_post",
          payload: {
            product_item_id: product.item_id,
            notion_page_id: product.notion_page_id,
            product_name: product.product_name,
            price_min: product.price_min,
            image_url: product.image_url,
            offer_link: product.offer_link,
            channel,
            format,
            extra_instruction: extraInstruction.trim() || undefined,
          },
        }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? "Erro ao gerar post de imagem");
      }

      await refreshSummary();
      pushToast({
        title: "Post de imagem na fila",
        description:
          data.message ?? `Arte (${format}) enviada para ${channel}.`,
        type: "success",
      });
      setExtraInstruction("");
      onSuccess?.();
      onClose();
    } catch (err) {
      pushToast({
        title: "Falha ao gerar post de imagem",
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
      title="Gerar Post (Imagem)"
      subtitle="Crie arte promocional e legenda para Feed, Stories ou Comunidade"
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
                htmlFor="img-channel"
                className="text-xs font-medium text-[#A1A1AA]"
              >
                Canal de Destino
              </label>
              <Select
                id="img-channel"
                value={channel}
                onChange={(e) => setChannel(e.target.value)}
              >
                {IMAGE_CHANNELS.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="img-format"
                className="text-xs font-medium text-[#A1A1AA]"
              >
                Formato da Arte
              </label>
              <Select
                id="img-format"
                value={format}
                onChange={(e) => setFormat(e.target.value)}
              >
                {IMAGE_FORMATS.map((fmt) => (
                  <option key={fmt} value={fmt}>
                    {fmt}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="img-instruction"
              className="text-xs font-medium text-[#A1A1AA] flex items-center gap-1.5"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#A1A1AA]" />
              Instrução extra (opcional)
            </label>
            <Textarea
              id="img-instruction"
              value={extraInstruction}
              onChange={(e) => setExtraInstruction(e.target.value)}
              placeholder="Ex: Destacar selo 'Oferta Relâmpago' e preço parcelado na arte."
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
                  Gerando Post...
                </>
              ) : (
                <>
                  <ImagePlus className="h-4 w-4" />
                  Confirmar e Gerar Arte
                </>
              )}
            </Button>
          </div>
        </form>
      ) : null}
    </Modal>
  );
}
