import * as React from "react";
import { cn } from "@/lib/utils";

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = "text", ...props }, ref) => {
    return (
      <input
        ref={ref}
        type={type}
        className={cn(
          "flex h-9 w-full rounded-lg border border-white/[0.08] bg-[#121218]/90 px-3 py-1.5 text-sm text-[#F4F4F5] placeholder:text-[#71717A] transition-all focus-visible:outline-none focus-visible:border-fuchsia-500/60 focus-visible:ring-1 focus-visible:ring-fuchsia-500/25 focus-visible:shadow-[0_0_16px_rgba(236,72,153,0.16)] disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
        {...props}
      />
    );
  },
);
Input.displayName = "Input";
