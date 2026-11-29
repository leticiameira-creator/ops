import * as React from "react";
import { cn } from "@/lib/utils";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?:
    | "primary"
    | "shopee"
    | "emerald"
    | "danger"
    | "hermes"
    | "secondary"
    | "ghost"
    | "outline";
  size?: "sm" | "md" | "lg" | "icon";
}

const variantClasses: Record<NonNullable<ButtonProps["variant"]>, string> = {
  primary:
    "bg-gradient-to-r from-[#8b5cf6] via-[#ec4899] to-[#fb923c] text-white font-semibold hover:shadow-[0_0_20px_rgba(236,72,153,0.35)] hover:brightness-105",
  shopee:
    "bg-[#F97316]/15 text-[#FB923C] border border-[#F97316]/30 hover:bg-[#F97316]/25 hover:text-[#FDBA74]",
  emerald:
    "bg-[#10B981] text-[#060608] font-semibold hover:bg-[#0ea572] shadow-sm",
  danger:
    "bg-[#EF4444]/10 text-[#FCA5A5] border border-[#EF4444]/30 hover:bg-[#EF4444]/20 hover:text-white",
  hermes:
    "bg-gradient-to-r from-[#8b5cf6] via-[#ec4899] to-[#fb923c] text-white font-semibold hover:shadow-[0_0_20px_rgba(236,72,153,0.35)] hover:brightness-105",
  secondary:
    "bg-[#121218]/90 text-[#E4E4E7] border border-white/[0.07] hover:bg-[#181822] hover:border-fuchsia-500/30 hover:text-[#F4F4F5]",
  outline:
    "bg-transparent text-[#E4E4E7] border border-white/[0.07] hover:bg-[#121218]/90 hover:border-fuchsia-500/30 hover:text-[#F4F4F5]",
  ghost:
    "bg-transparent text-[#A1A1AA] hover:bg-[#181822] hover:text-[#F4F4F5]",
};

const sizeClasses: Record<NonNullable<ButtonProps["size"]>, string> = {
  sm: "h-8 px-3 text-xs rounded-md gap-1.5",
  md: "h-9 px-3.5 text-sm rounded-lg gap-2",
  lg: "h-10 px-4 text-sm rounded-lg gap-2",
  icon: "h-8 w-8 rounded-lg p-0",
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "secondary", size = "md", type = "button", ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          "inline-flex items-center justify-center font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/25 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0A0A0B] disabled:pointer-events-none disabled:opacity-40 select-none whitespace-nowrap",
          variantClasses[variant],
          sizeClasses[size],
          className,
        )}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";
