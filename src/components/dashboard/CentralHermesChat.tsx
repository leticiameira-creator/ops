"use client";

import React, { useEffect, useRef } from "react";
import {
  AlertTriangle,
  ArrowUp,
  Cpu,
  Loader2,
  Mic,
  Plus,
  Square,
} from "lucide-react";
import { MarkdownRenderer } from "@/components/hermes/MarkdownRenderer";
import { useHermesChat } from "@/components/hermes/useHermesChat";
import { cn } from "@/lib/utils";

const CENTRAL_QUICK_CHIPS = [
  "Top ofertas de maior lucro hoje",
  "Próximo vídeo para aprovar",
  "Verificar saúde dos serviços",
];

interface CentralHermesChatProps {
  onHasMessagesChange?: (hasMessages: boolean) => void;
}

export function CentralHermesChat({
  onHasMessagesChange,
}: CentralHermesChatProps) {
  const {
    messages,
    input,
    setInput,
    isStreaming,
    isRecording,
    isTranscribing,
    formattedRecordTime,
    micError,
    hasUserMessages,
    sendMessage,
    stopStreaming,
    toggleMic,
    clearHistory,
  } = useHermesChat("ops-central-hermes");

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    onHasMessagesChange?.(hasUserMessages);
  }, [hasUserMessages, onHasMessagesChange]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [input]);

  useEffect(() => {
    if (hasUserMessages) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isStreaming, hasUserMessages]);

  return (
    <div className="space-y-4">
      {/* Chips rápidos ou Sessão Ativa do Hermes */}
      {!hasUserMessages ? (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {CENTRAL_QUICK_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={isStreaming}
              onClick={() => void sendMessage(chip)}
              className="rounded-lg border border-white/[0.08] bg-[#0c0c13]/82 px-3 py-1.5 text-xs text-[#E4E4E7] hover:border-fuchsia-500/30 hover:bg-[#14141d] transition-colors disabled:opacity-40"
            >
              {chip}
            </button>
          ))}
        </div>
      ) : (
        <div className="space-y-4 border-t border-white/[0.07] pt-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-6 w-6 items-center justify-center rounded-md border border-white/[0.10] bg-[#121218] text-fuchsia-300">
                <Cpu className="h-3.5 w-3.5" />
              </div>
              <span className="text-xs font-medium text-[#F4F4F5]">
                Sessão Hermes
              </span>
            </div>

            <button
              type="button"
              onClick={clearHistory}
              className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0c0c13]/82 px-2.5 py-1 text-xs text-[#A1A1AA] hover:border-fuchsia-500/30 hover:text-[#F4F4F5] transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              Nova conversa
            </button>
          </div>

          <div className="space-y-4">
            {messages.slice(1).map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  className={cn(
                    "flex flex-col gap-1.5",
                    isUser ? "items-end" : "items-start",
                  )}
                >
                  {isUser ? (
                    <div className="max-w-[85%] rounded-2xl rounded-br-sm border border-fuchsia-500/20 bg-[#14141d] px-4 py-2.5 text-sm text-[#F4F4F5]">
                      <p className="whitespace-pre-wrap leading-relaxed">
                        {msg.content}
                      </p>
                    </div>
                  ) : (
                    <div className="flex w-full items-start gap-3">
                      <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-white/[0.08] bg-[#0e0e14] font-mono text-[10px] font-semibold text-fuchsia-300">
                        H
                      </div>
                      <div className="min-w-0 flex-1 rounded-xl border border-white/[0.08] bg-[#0c0c13]/82 px-4 py-3">
                        {msg.content ? (
                          <MarkdownRenderer content={msg.content} />
                        ) : isStreaming ? (
                          <div className="flex items-center gap-2 text-xs text-[#A1A1AA] py-0.5">
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-fuchsia-400" />
                            <span>Hermes consultando base operacional...</span>
                          </div>
                        ) : (
                          <p className="text-xs text-[#71717A]">
                            Sem resposta retornada pelo servidor.
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>
        </div>
      )}

      {/* Barra de Comando Inferior Sticky */}
      <div className="sticky bottom-0 z-20 bg-gradient-to-t from-[#07070c]/85 via-[#07070c]/45 to-transparent pt-3 pb-1">
        <div className="space-y-2">
          {isRecording ? (
            <div className="flex items-center justify-between rounded-xl border border-[#EF4444]/35 bg-[#EF4444]/10 px-3.5 py-2 text-xs">
              <div className="flex items-center gap-2.5 text-[#FCA5A5]">
                <span className="h-2 w-2 rounded-full bg-[#EF4444] animate-pulse" />
                <div className="flex items-center gap-0.5 h-3.5" aria-hidden="true">
                  {[0, 1, 2, 3, 4].map((bar) => (
                    <span
                      key={bar}
                      className="w-0.5 h-3.5 rounded-full bg-[#EF4444] animate-voice-wave"
                      style={{ animationDelay: `${bar * 0.12}s` }}
                    />
                  ))}
                </div>
                <span className="font-medium">Gravando comando de voz...</span>
              </div>
              <span className="font-mono text-xs font-semibold text-[#F4F4F5]">
                {formattedRecordTime}
              </span>
            </div>
          ) : null}

          {isTranscribing ? (
            <div className="flex items-center gap-2 rounded-xl border border-fuchsia-500/25 bg-[#0e0e14] px-3.5 py-2 text-xs text-[#E4E4E7]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-fuchsia-400" />
              <span>Transcrevendo áudio via Groq Whisper...</span>
            </div>
          ) : null}

          {micError ? (
            <div className="flex items-start gap-2 rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#FCA5A5]">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#EF4444]" />
              <span>{micError}</span>
            </div>
          ) : null}

          <div className="rounded-2xl border border-white/[0.08] bg-[#121218]/90 p-2.5 shadow-cockpit focus-within:border-fuchsia-500/60 focus-within:shadow-[0_0_24px_rgba(236,72,153,0.16)] transition-all">
            <div className="flex items-end gap-2">
              <textarea
                id="central-hermes-input"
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
                placeholder="Envie uma instrução ao Hermes ou use o microfone (Enter envia)..."
                className="max-h-[160px] min-h-[40px] flex-1 resize-none bg-transparent px-2.5 py-2 text-sm text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none"
              />

              <button
                type="button"
                onClick={() => void toggleMic()}
                disabled={isTranscribing || isStreaming}
                title={isRecording ? "Parar gravação" : "Comando de voz"}
                aria-label={isRecording ? "Parar gravação" : "Gravar áudio"}
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-all",
                  isRecording
                    ? "bg-[#EF4444] text-white animate-pulse"
                    : "bg-[#181822] border border-white/[0.08] text-[#A1A1AA] hover:border-fuchsia-500/30 hover:text-[#F4F4F5]",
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
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#EF4444]/35 bg-[#EF4444]/15 text-[#FCA5A5] hover:bg-[#EF4444]/25"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void sendMessage(input)}
                  disabled={!input.trim() || isTranscribing}
                  title="Enviar comando"
                  aria-label="Enviar mensagem"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-[#8b5cf6] via-[#ec4899] to-[#fb923c] text-white hover:shadow-[0_0_20px_rgba(236,72,153,0.35)] hover:brightness-105 transition-all disabled:opacity-35"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="mt-1.5 flex items-center justify-between px-2.5 text-[10px] text-[#71717A]">
              <span>Enter envia • Shift+Enter quebra linha</span>
              <span className="font-mono">⌘K foca comando</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
