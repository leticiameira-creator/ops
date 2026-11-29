import * as React from "react";
import { cn } from "@/lib/utils";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?:
    | "default"
    | "shopee"
    | "emerald"
    | "danger"
    | "warning"
    | "hermes"
    | "muted";
}

const badgeVariants: Record<NonNullable<BadgeProps["variant"]>, string> = {
  default: "bg-[#18181B] text-[#E4E4E7] border-white/[0.08]",
  shopee: "bg-[#F97316]/10 text-[#FB923C] border-[#F97316]/25",
  emerald: "bg-[#10B981]/10 text-[#34D399] border-[#10B981]/25",
  danger: "bg-[#EF4444]/10 text-[#FCA5A5] border-[#EF4444]/25",
  warning: "bg-amber-500/10 text-amber-300 border-amber-500/25",
  hermes: "bg-[#18181B] text-[#E4E4E7] border-white/[0.12]",
  muted: "bg-[#111113] text-[#71717A] border-white/[0.06]",
};

export function Badge({
  className,
  variant = "default",
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium leading-4 whitespace-nowrap",
        badgeVariants[variant],
        className,
      )}
      {...props}
    />
  );
}
