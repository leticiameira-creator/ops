"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
} from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";

type ToastType = "success" | "error" | "info";

interface ToastItem {
  id: number;
  title: string;
  description?: string;
  type: ToastType;
}

interface ToastContextValue {
  pushToast: (input: {
    title: string;
    description?: string;
    type?: ToastType;
  }) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const idRef = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    (input: { title: string; description?: string; type?: ToastType }) => {
      const id = idRef.current++;
      const item: ToastItem = {
        id,
        title: input.title,
        description: input.description,
        type: input.type ?? "info",
      };
      setToasts((prev) => [...prev.slice(-3), item]);
      setTimeout(() => {
        dismiss(id);
      }, 4200);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        className="fixed bottom-4 right-4 z-[70] flex w-full max-w-sm flex-col gap-2 pointer-events-none px-4 sm:px-0"
        aria-live="polite"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={cn(
              "pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-3 shadow-2xl backdrop-blur-md transition-all",
              toast.type === "success" &&
                "border-[#10B981]/30 bg-[#111113]/95 text-[#F4F4F5]",
              toast.type === "error" &&
                "border-[#EF4444]/35 bg-[#181113]/95 text-[#F4F4F5]",
              toast.type === "info" &&
                "border-white/[0.12] bg-[#111113]/95 text-[#F4F4F5]",
            )}
          >
            {toast.type === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" />
            ) : toast.type === "error" ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" />
            ) : (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#A1A1AA]" />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#F4F4F5]">
                {toast.title}
              </p>
              {toast.description ? (
                <p className="mt-0.5 text-xs text-[#A1A1AA]">
                  {toast.description}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label="Fechar notificação"
              className="rounded p-0.5 text-[#71717A] hover:text-[#F4F4F5]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast deve ser utilizado dentro de ToastProvider");
  }
  return ctx;
}
