"use client";

import React, { useEffect, useState } from "react";
import { ImageOff } from "lucide-react";
import { cn } from "@/lib/utils";

interface ProductImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function ProductImage({
  src,
  alt,
  className,
  fallbackLabel = "Sem imagem",
}: ProductImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const cleanSrc = src?.trim() ?? "";
  const canRenderImg = Boolean(cleanSrc) && !failed;

  if (!canRenderImg) {
    return (
      <div
        className={cn(
          "flex h-full w-full flex-col items-center justify-center gap-1 bg-gradient-to-br from-[#18181B] to-[#0A0A0B] text-[#71717A] p-2 text-center",
          className,
        )}
      >
        <ImageOff className="h-4 w-4 text-[#71717A]" />
        <span className="text-[10px] font-medium text-[#71717A] line-clamp-1">
          {fallbackLabel}
        </span>
      </div>
    );
  }

  return (
    <img
      src={cleanSrc}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={cn("h-full w-full object-cover", className)}
    />
  );
}
