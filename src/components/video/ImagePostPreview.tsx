"use client";

import React, { useState } from "react";
import { ExternalLink, ImageIcon, ZoomIn } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ProductImage } from "@/components/ui/ProductImage";
import { cn } from "@/lib/utils";
import type { VideoJobStatus } from "@/types";

interface ImagePostPreviewProps {
  imageUrl: string | null;
  title: string;
  templateName: string;
  status: VideoJobStatus;
  subId?: string | null;
  compact?: boolean;
}

export function ImagePostPreview({
  imageUrl,
  title,
  templateName,
  status,
  subId,
  compact = false,
}: ImagePostPreviewProps) {
  const [zoomOpen, setZoomOpen] = useState(false);

  const isVertical916 =
    templateName.includes("9:16") ||
    templateName.toLowerCase().includes("stories");

  return (
    <div className="w-full space-y-2.5">
      <div
        className={cn(
          "relative mx-auto w-full overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0A0A0B] shadow-cockpit",
          isVertical916 ? "aspect-[9/16]" : "aspect-[4/5]",
          compact ? "max-w-[240px]" : "max-w-[290px]",
        )}
      >
        <ProductImage
          src={imageUrl}
          alt={title}
          fallbackLabel={
            status === "rendering" || status === "queued"
              ? "Gerando arte..."
              : "Arte indisponível"
          }
        />

        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 pointer-events-none">
          <Badge variant="default" className="text-[10px] shadow bg-black/80">
            <ImageIcon className="h-3 w-3" />
            {templateName}
          </Badge>
          {subId ? (
            <span className="rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] text-[#E4E4E7] border border-white/[0.12]">
              {subId}
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex items-center justify-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={!imageUrl}
          onClick={() => setZoomOpen(true)}
        >
          <ZoomIn className="h-3.5 w-3.5" />
          Ampliar
        </Button>

        {imageUrl ? (
          <a
            href={imageUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-white/[0.08] bg-[#18181B] px-3 text-xs font-medium text-[#E4E4E7] hover:border-white/[0.16] hover:text-[#F4F4F5] transition-colors"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Abrir aba
          </a>
        ) : null}
      </div>

      <Modal
        open={zoomOpen}
        onClose={() => setZoomOpen(false)}
        title="Preview da Arte (Post Imagem)"
        subtitle={templateName}
        maxWidthClass="max-w-2xl"
      >
        <div className="flex flex-col items-center gap-3">
          <div className="w-full max-h-[70vh] overflow-hidden rounded-xl border border-white/[0.08] bg-[#0A0A0B] flex items-center justify-center">
            <ProductImage
              src={imageUrl}
              alt={title}
              className="max-h-[70vh] w-auto object-contain"
            />
          </div>
          <p className="text-xs text-[#A1A1AA] text-center">{title}</p>
        </div>
      </Modal>
    </div>
  );
}
