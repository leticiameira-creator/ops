"use client";

import React, { useEffect, useRef } from "react";
import {
  AlertTriangle,
  ArrowUp,
  Cpu,
  Loader2,
  Mic,
  Pin,
  PinOff,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { MarkdownRenderer } from "@/components/hermes/MarkdownRenderer";
import { useHermesChat } from "@/components/hermes/useHermesChat";
import { useOps } from "@/components/layout/OpsContext";
import { cn } from "@/lib/utils";

const DRAWER_QUICK_CHIPS = [
  "Top 3 ofertas de maior lucro hoje",
  "Listar pendências na fila",
  "Verificar saúde dos serviços",
];

export function HermesDrawer() {
  const {
    hermesOpen,
    setHermesOpen,
    hermesPinned,
    setHermesPinned,
    mockMode,
  } = useOps();

  const {
    messages,
    input,
    setInput,
    isStreaming,
    isRecording,
    isTranscribing,
    formattedRecordTime,
    micError,
    sendMessage,
    stopStreaming,
    toggleMic,
    clearHistory,
  } = useHermesChat("ops-cockpit-drawer");

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isStreaming]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 130)}px`;
  }, [input]);

  if (!hermesOpen) return null;

  return (
    <aside
      aria-label="Painel Hermes AI"
      className={cn(
        "fixed inset-y-0 right-0 z-40 h-screen flex flex-col border-l border-white/[0.06] bg-[#09090d] text-[#F4F4F5]",
        hermesPinned
          ? "w-full sm:w-[400px] xl:w-[390px]"
          : "w-full sm:w-[410px] shadow-2xl",
      )}
    >
      {/* Header minimalista */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-white/[0.06] bg-[#09090d] px-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-7 w-7 items-center justify-center rounded-md border border-white/[0.12] bg-[#18181B] text-[#F4F4F5]">
            <Cpu className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm font-semibold text-[#F4F4F5]">Hermes</h2>
              <span className="rounded border border-white/[0.08] bg-[#18181B] px-1.5 py-0.5 font-mono text-[10px] text-[#A1A1AA]">
                {mockMode ? "Mock" : "Gateway"}
              </span>
            </div>
            <p className="text-[11px] text-[#71717A] truncate">
              {isStreaming ? "Processando tokens..." : "Atalho rápido ⌘K"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={clearHistory}
            title="Limpar histórico"
            className="rounded-lg p-1.5 text-[#71717A] hover:bg-[#18181B] hover:text-[#F4F4F5] transition-colors"
          >
            <Trash2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setHermesPinned((p) => !p)}
            title={hermesPinned ? "Desafixar painel" : "Fixar painel lateralmente"}
            className={cn(
              "hidden xl:inline-flex rounded-lg p-1.5 transition-colors",
              hermesPinned
                ? "bg-[#18181B] text-[#F4F4F5] border border-white/[0.12]"
                : "text-[#71717A] hover:bg-[#18181B] hover:text-[#F4F4F5]",
            )}
          >
            {hermesPinned ? (
              <PinOff className="h-4 w-4" />
            ) : (
              <Pin className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setHermesOpen(false)}
            aria-label="Fechar Hermes"
            className="rounded-lg p-1.5 text-[#71717A] hover:bg-[#18181B] hover:text-[#F4F4F5] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Histórico */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((msg) => {
          const isUser = msg.role === "user";
          return (
            <div
              key={msg.id}
              className={cn(
                "flex flex-col gap-1",
                isUser ? "items-end" : "items-start",
              )}
            >
              <div
                className={cn(
                  "max-w-[92%] rounded-xl px-3.5 py-2.5",
                  isUser
                    ? "bg-[#18181B] border border-white/[0.12] text-[#F4F4F5] text-xs sm:text-[13px]"
                    : "bg-[#0A0A0B] border border-white/[0.08] text-[#E4E4E7] w-full",
                )}
              >
                {isUser ? (
                  <p className="whitespace-pre-wrap leading-relaxed">
                    {msg.content}
                  </p>
                ) : msg.content ? (
                  <MarkdownRenderer content={msg.content} />
                ) : isStreaming ? (
                  <div className="flex items-center gap-2 text-xs text-[#A1A1AA] py-1">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Consultando operação...</span>
                  </div>
                ) : (
                  <p className="text-xs text-[#71717A]">
                    Sem resposta retornada pelo servidor.
                  </p>
                )}
              </div>
            </div>
          );
        })}
        <div ref={scrollEndRef} />
      </div>

      {/* Chips + Barra de comando */}
      <div className="border-t border-white/[0.06] bg-[#060608] p-3 space-y-2.5">
        <div className="flex flex-wrap gap-1.5">
          {DRAWER_QUICK_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={isStreaming}
              onClick={() => void sendMessage(chip)}
              className="rounded-full border border-white/[0.07] bg-[#0e0e14]/85 px-2.5 py-1 text-[11px] text-[#A1A1AA] hover:border-fuchsia-500/30 hover:text-[#F4F4F5] transition-colors disabled:opacity-45 text-left"
            >
              {chip}
            </button>
          ))}
        </div>

        {isRecording ? (
          <div className="flex items-center justify-between rounded-lg border border-[#EF4444]/35 bg-[#EF4444]/10 px-3 py-1.5 text-xs">
            <div className="flex items-center gap-2 text-[#FCA5A5]">
              <span className="h-2 w-2 rounded-full bg-[#EF4444] animate-pulse" />
              <div className="flex items-center gap-0.5 h-3">
                {[0, 1, 2, 3].map((bar) => (
                  <span
                    key={bar}
                    className="w-0.5 h-3 rounded-full bg-[#EF4444] animate-voice-wave"
                    style={{ animationDelay: `${bar * 0.14}s` }}
                  />
                ))}
              </div>
              <span>Gravando voz...</span>
            </div>
            <span className="font-mono font-semibold text-[#F4F4F5]">
              {formattedRecordTime}
            </span>
          </div>
        ) : null}

        {isTranscribing ? (
          <div className="flex items-center gap-2 rounded-lg border border-white/[0.10] bg-[#18181B] px-3 py-1.5 text-xs text-[#E4E4E7]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>Transcrevendo áudio via Groq Whisper...</span>
          </div>
        ) : null}

        {micError ? (
          <div className="flex items-start gap-2 rounded-lg border border-[#EF4444]/30 bg-[#EF4444]/10 px-2.5 py-1.5 text-[11px] text-[#FCA5A5]">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#EF4444]" />
            <span>{micError}</span>
          </div>
        ) : null}

        <div className="flex items-end gap-2 rounded-xl border border-white/[0.08] bg-[#121218]/90 p-2 focus-within:border-fuchsia-500/60 focus-within:shadow-[0_0_20px_rgba(236,72,153,0.16)] transition-all">
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void sendMessage(input);
              }
            }}
            placeholder="Comando para o Hermes..."
            className="max-h-[130px] min-h-[34px] flex-1 resize-none bg-transparent px-2 py-1.5 text-xs sm:text-sm text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none"
          />

          <button
            type="button"
            onClick={() => void toggleMic()}
            disabled={isTranscribing || isStreaming}
            title={isRecording ? "Parar gravação" : "Gravar comando de voz"}
            aria-label={isRecording ? "Parar gravação" : "Gravar áudio"}
            className={cn(
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-all",
              isRecording
                ? "bg-[#EF4444] text-white animate-pulse"
                : "bg-[#18181B] text-[#A1A1AA] hover:text-[#F4F4F5] border border-white/[0.08]",
              "disabled:opacity-40",
            )}
          >
            {isRecording ? (
              <Square className="h-3.5 w-3.5 fill-current" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
          </button>

          {isStreaming ? (
            <button
              type="button"
              onClick={stopStreaming}
              title="Parar geração"
              aria-label="Interromper resposta"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EF4444]/15 text-[#FCA5A5] border border-[#EF4444]/35 hover:bg-[#EF4444]/25"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void sendMessage(input)}
              disabled={!input.trim() || isTranscribing}
              title="Enviar mensagem"
              aria-label="Enviar mensagem"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-r from-[#8b5cf6] via-[#ec4899] to-[#fb923c] text-white hover:shadow-[0_0_16px_rgba(236,72,153,0.35)] transition-all disabled:opacity-30"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
