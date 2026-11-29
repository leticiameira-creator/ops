"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useToast } from "@/components/ui/toast";
import type { HermesChatMessage } from "@/types";

export const HERMES_WELCOME_MESSAGE: HermesChatMessage = {
  id: "hermes-welcome",
  role: "assistant",
  content:
    "Olá! Sou o **Hermes**, copiloto operacional do **Ops**.\n\nConsulte margens das ofertas da Shopee no Notion, acompanhe aprovações pendentes ou envie comandos por texto ou voz.",
  createdAt: "init",
};

export function formatVoiceTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function useHermesChat(sessionKey = "ops-hermes-session") {
  const { pushToast } = useToast();

  const [messages, setMessages] = useState<HermesChatMessage[]>([
    HERMES_WELCOME_MESSAGE,
  ]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const msgCounterRef = useRef(1);
  const sessionKeyRef = useRef(sessionKey);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (audioStreamRef.current) {
        audioStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      abortControllerRef.current?.abort();
    };
  }, []);

  const stopStreaming = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  const clearHistory = useCallback(() => {
    abortControllerRef.current?.abort();
    setMessages([HERMES_WELCOME_MESSAGE]);
    setMicError(null);
  }, []);

  const sendMessage = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed || isStreaming) return;

      setMicError(null);
      const userId = `u-${msgCounterRef.current++}`;
      const assistantId = `a-${msgCounterRef.current++}`;

      const userMsg: HermesChatMessage = {
        id: userId,
        role: "user",
        content: trimmed,
        createdAt: new Date().toISOString(),
      };

      const historyForApi = [...messages, userMsg]
        .filter((m) => m.id !== HERMES_WELCOME_MESSAGE.id)
        .map((m) => ({ role: m.role, content: m.content }));

      setMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: assistantId,
          role: "assistant",
          content: "",
          createdAt: new Date().toISOString(),
        },
      ]);
      setInput("");

      setIsStreaming(true);
      const controller = new AbortController();
      abortControllerRef.current = controller;
      let timedOut = false;
      const clientTimeoutId = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, 130_000);

      try {
        const res = await fetch("/api/hermes/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages: historyForApi,
            sessionKey: sessionKeyRef.current,
          }),
          signal: controller.signal,
        });

        if (!res.ok) {
          const errJson = (await res.json().catch(() => ({}))) as {
            error?: string;
            detail?: string;
            message?: string;
          };
          const errMessage =
            [errJson.error, errJson.detail].filter(Boolean).join(" — ") ||
            errJson.message ||
            `Falha ao consultar Hermes (HTTP ${res.status})`;
          throw new Error(errMessage);
        }

        const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
        if (contentType.includes("application/json")) {
          const json = (await res.json().catch(() => ({}))) as {
            choices?: Array<{ message?: { content?: string } }>;
            reply?: string;
            content?: string;
            error?: string;
          };
          if (json.error) {
            throw new Error(json.error);
          }
          const fullText =
            json.choices?.[0]?.message?.content ??
            json.reply ??
            json.content ??
            "";
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    content:
                      fullText ||
                      "**Erro no Hermes:** Resposta vazia retornada pelo servidor.",
                  }
                : m,
            ),
          );
          return;
        }

        if (!res.body) {
          throw new Error("Servidor retornou resposta sem conteúdo.");
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buffer = "";
        let receivedAnyToken = false;

        const processSseLine = (rawLine: string): boolean => {
          const line = rawLine.trim();
          if (!line || !line.startsWith("data:")) return false;
          const payloadStr = line.slice(5).trim();
          if (payloadStr === "[DONE]") return true;

          try {
            const parsed = JSON.parse(payloadStr) as {
              choices?: Array<{
                delta?: { content?: string };
                message?: { content?: string };
              }>;
              error?: string | { message?: string };
            };
            const streamError =
              typeof parsed.error === "string"
                ? parsed.error
                : parsed.error?.message;
            if (streamError) {
              throw new Error(streamError);
            }
            const token =
              parsed.choices?.[0]?.delta?.content ??
              parsed.choices?.[0]?.message?.content ??
              "";
            if (token) {
              receivedAnyToken = true;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId
                    ? { ...m, content: m.content + token }
                    : m,
                ),
              );
            }
          } catch (parseErr) {
            if (
              parseErr instanceof Error &&
              parseErr.name !== "SyntaxError"
            ) {
              throw parseErr;
            }
          }

          return false;
        };

        let doneStream = false;
        while (!doneStream) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const rawLine of lines) {
            if (processSseLine(rawLine)) {
              doneStream = true;
              break;
            }
          }
        }

        if (!doneStream) {
          buffer += decoder.decode();
          if (buffer.trim()) {
            for (const rawLine of buffer.split("\n")) {
              if (processSseLine(rawLine)) break;
            }
          }
        }

        if (!receivedAnyToken) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId && !m.content
                ? {
                    ...m,
                    content:
                      "**Erro no Hermes:** O servidor encerrou a conexão sem enviar resposta.",
                  }
                : m,
            ),
          );
        }
      } catch (err) {
        if (timedOut) {
          const timeoutText =
            "**Erro no Hermes:** Tempo limite excedido ao consultar o Hermes na VPS.";
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    content: m.content
                      ? `${m.content}\n\n${timeoutText}`
                      : timeoutText,
                  }
                : m,
            ),
          );
        } else if (err instanceof DOMException && err.name === "AbortError") {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId && !m.content
                ? { ...m, content: "_Geração interrompida pelo operador._" }
                : m,
            ),
          );
        } else {
          const errMsg =
            err instanceof Error ? err.message : "Erro ao processar resposta";
          const formattedErr = `**Erro no Hermes:** ${errMsg}`;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? {
                    ...m,
                    content: m.content
                      ? `${m.content}\n\n${formattedErr}`
                      : formattedErr,
                  }
                : m,
            ),
          );
        }
      } finally {
        clearTimeout(clientTimeoutId);
        setIsStreaming(false);
        abortControllerRef.current = null;
      }
    },
    [isStreaming, messages],
  );

  const stopRecording = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  }, []);

  const toggleMic = useCallback(async () => {
    setMicError(null);

    if (isRecording) {
      stopRecording();
      return;
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      const msg =
        "Microfone indisponível neste navegador ou em conexão não segura (exige HTTPS ou localhost).";
      setMicError(msg);
      pushToast({
        title: "Microfone indisponível",
        description: msg,
        type: "error",
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioStreamRef.current = stream;
      audioChunksRef.current = [];

      const preferredTypes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
      ];
      const mimeType = preferredTypes.find((type) =>
        MediaRecorder.isTypeSupported(type),
      );
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        audioStreamRef.current = null;

        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        audioChunksRef.current = [];

        if (blob.size === 0) {
          setMicError("Nenhum áudio capturado. Tente falar novamente.");
          return;
        }

        setIsTranscribing(true);
        try {
          const form = new FormData();
          form.append("file", blob, "hermes-voice.webm");

          const res = await fetch("/api/voice/transcribe", {
            method: "POST",
            body: form,
          });
          const data = (await res.json()) as { text?: string; error?: string };

          if (!res.ok) {
            throw new Error(data.error ?? "Falha ao transcrever áudio");
          }

          const transcribed = (data.text ?? "").trim();
          if (transcribed) {
            setInput(transcribed);
            await sendMessage(transcribed);
          } else {
            setMicError("Não foi possível reconhecer fala no áudio.");
          }
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : "Erro ao transcrever voz";
          setMicError(msg);
          pushToast({
            title: "Erro na transcrição",
            description: msg,
            type: "error",
          });
        } finally {
          setIsTranscribing(false);
        }
      };

      setRecordSeconds(0);
      setIsRecording(true);
      recorder.start(250);
      timerRef.current = setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch (err) {
      let friendly = "Não foi possível acessar o microfone.";
      if (err instanceof DOMException) {
        if (
          err.name === "NotAllowedError" ||
          err.name === "PermissionDeniedError"
        ) {
          friendly =
            "Permissão de microfone negada pelo navegador. Habilite o microfone para usar comandos por voz.";
        } else if (err.name === "NotFoundError") {
          friendly = "Nenhum microfone conectado foi detectado.";
        }
      }
      setMicError(friendly);
      pushToast({
        title: "Acesso ao microfone bloqueado",
        description: friendly,
        type: "error",
      });
    }
  }, [isRecording, pushToast, sendMessage, stopRecording]);

  const hasUserMessages = messages.some((m) => m.role === "user");

  return {
    messages,
    input,
    setInput,
    isStreaming,
    isRecording,
    isTranscribing,
    recordSeconds,
    formattedRecordTime: formatVoiceTimer(recordSeconds),
    micError,
    hasUserMessages,
    sendMessage,
    stopStreaming,
    toggleMic,
    clearHistory,
  };
}
