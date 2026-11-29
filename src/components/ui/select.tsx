import * as React from "react";
import { cn } from "@/lib/utils";

export type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement>;

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, children, ...props }, ref) => {
    return (
      <select
        ref={ref}
        className={cn(
          "flex h-9 w-full rounded-lg border border-white/[0.08] bg-[#121218]/90 px-3 py-1.5 text-sm text-[#F4F4F5] transition-all focus-visible:outline-none focus-visible:border-fuchsia-500/60 focus-visible:ring-1 focus-visible:ring-fuchsia-500/25 disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
        {...props}
      >
        {children}
      </select>
    );
  },
);
Select.displayName = "Select";
