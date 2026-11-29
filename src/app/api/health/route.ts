import { NextResponse } from "next/server";
import { getServerEnv, isMockMode } from "@/lib/env";
import { checkNotionHealth } from "@/lib/notion-service";
import type { HealthResponse, HealthServiceCheck } from "@/types";

export const dynamic = "force-dynamic";

const PROBE_TIMEOUT_MS = 1500;

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
): Promise<{ ok: boolean; status: number; latencyMs: number }> {
  const controller = new AbortController();
  const startedAt = Date.now();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      cache: "no-store",
    });
    return {
      ok: res.ok,
      status: res.status,
      latencyMs: Date.now() - startedAt,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function checkHermes(mockMode: boolean): Promise<HealthServiceCheck> {
  const env = getServerEnv();
  const rawUrl = process.env.HERMES_API_URL?.trim() ?? "";
  const isDefaultLocalUrl = !rawUrl || rawUrl === "http://127.0.0.1:8642";

  if (!env.hermesApiKey && isDefaultLocalUrl) {
    return {
      id: "hermes",
      name: "Hermes Agent Gateway",
      status: mockMode ? "mock" : "offline",
      latencyMs: 0,
      detail: mockMode
        ? "Streaming SSE simulado (Modo Mock)"
        : "HERMES_API_KEY / HERMES_API_URL não configurados",
    };
  }

  try {
    const headers: Record<string, string> = {};
    if (env.hermesApiKey) {
      headers.Authorization = `Bearer ${env.hermesApiKey}`;
    }

    let probe = await fetchWithTimeout(`${env.hermesApiUrl}/health`, {
      headers,
    });
    if (!probe.ok && probe.status === 404) {
      probe = await fetchWithTimeout(`${env.hermesApiUrl}/v1/models`, {
        headers,
      });
    }

    if (probe.ok) {
      return {
        id: "hermes",
        name: "Hermes Agent Gateway",
        status: "online",
        latencyMs: probe.latencyMs,
        detail: `Gateway respondendo (HTTP ${probe.status})`,
      };
    }

    return {
      id: "hermes",
      name: "Hermes Agent Gateway",
      status: mockMode ? "mock" : "offline",
      latencyMs: probe.latencyMs,
      detail: mockMode
        ? `Fallback Mock (Gateway retornou HTTP ${probe.status})`
        : `HTTP ${probe.status}`,
    };
  } catch (err) {
    return {
      id: "hermes",
      name: "Hermes Agent Gateway",
      status: mockMode ? "mock" : "offline",
      latencyMs: null,
      detail: mockMode
        ? "Fallback Mock (Gateway local não iniciado)"
        : err instanceof Error
          ? err.message
          : "Timeout/offline",
    };
  }
}

async function checkN8n(mockMode: boolean): Promise<HealthServiceCheck> {
  const env = getServerEnv();
  const rawUrl = process.env.N8N_WEBHOOK_BASE_URL?.trim() ?? "";
  const isDefaultLocalUrl =
    !rawUrl || rawUrl === "http://127.0.0.1:5678/webhook";

  if (!env.n8nWebhookSecret && isDefaultLocalUrl) {
    return {
      id: "n8n",
      name: "n8n (Webhooks)",
      status: mockMode ? "mock" : "offline",
      latencyMs: 0,
      detail: mockMode
        ? "Gatilhos simulados localmente (Modo Mock)"
        : "N8N_WEBHOOK_SECRET / N8N_WEBHOOK_BASE_URL não configurados",
    };
  }

  try {
    const parsed = new URL(env.n8nWebhookBaseUrl);
    const healthzUrl = `${parsed.protocol}//${parsed.host}/healthz`;
    const probe = await fetchWithTimeout(healthzUrl);
    if (probe.ok) {
      return {
        id: "n8n",
        name: "n8n (Webhooks)",
        status: "online",
        latencyMs: probe.latencyMs,
        detail: `Instância n8n saudável (HTTP ${probe.status})`,
      };
    }

    return {
      id: "n8n",
      name: "n8n (Webhooks)",
      status: mockMode ? "mock" : "offline",
      latencyMs: probe.latencyMs,
      detail: mockMode
        ? `Fallback Mock (n8n HTTP ${probe.status})`
        : `HTTP ${probe.status}`,
    };
  } catch (err) {
    return {
      id: "n8n",
      name: "n8n (Webhooks)",
      status: mockMode ? "mock" : "offline",
      latencyMs: null,
      detail: mockMode
        ? "Fallback Mock (n8n local não iniciado)"
        : err instanceof Error
          ? err.message
          : "Inacessível",
    };
  }
}

async function checkGroq(mockMode: boolean): Promise<HealthServiceCheck> {
  const env = getServerEnv();

  if (!env.groqApiKey) {
    return {
      id: "groq",
      name: "Transcrição de Voz (Groq Whisper)",
      status: mockMode ? "mock" : "offline",
      latencyMs: 0,
      detail: mockMode
        ? "Transcrição simulada em Modo Mock"
        : "GROQ_API_KEY não configurada",
    };
  }

  try {
    const probe = await fetchWithTimeout(
      "https://api.groq.com/openai/v1/models",
      {
        headers: {
          Authorization: `Bearer ${env.groqApiKey}`,
        },
      },
    );
    if (probe.ok) {
      return {
        id: "groq",
        name: "Transcrição de Voz (Groq Whisper)",
        status: "online",
        latencyMs: probe.latencyMs,
        detail: "whisper-large-v3-turbo pronto",
      };
    }
    return {
      id: "groq",
      name: "Transcrição de Voz (Groq Whisper)",
      status: mockMode ? "mock" : "offline",
      latencyMs: probe.latencyMs,
      detail: `Groq API HTTP ${probe.status}`,
    };
  } catch (err) {
    return {
      id: "groq",
      name: "Transcrição de Voz (Groq Whisper)",
      status: mockMode ? "mock" : "offline",
      latencyMs: null,
      detail: err instanceof Error ? err.message : "Erro ao consultar Groq",
    };
  }
}

export async function GET() {
  const mockMode = isMockMode();
  const nextCheck: HealthServiceCheck = {
    id: "nextjs",
    name: "Aplicação Next.js",
    status: "online",
    latencyMs: 1,
    detail: "BFF App Router (standalone ready)",
  };

  const [notion, hermes, n8n, groq] = await Promise.all([
    checkNotionHealth(),
    checkHermes(mockMode),
    checkN8n(mockMode),
    checkGroq(mockMode),
  ]);

  const services = [nextCheck, notion, hermes, n8n, groq];
  const hasOffline = services.some((s) => s.status === "offline");
  const status: HealthResponse["status"] = hasOffline
    ? "degraded"
    : mockMode
      ? "mock"
      : "ok";

  const body: HealthResponse = {
    status,
    mockMode,
    timestamp: new Date().toISOString(),
    services,
  };

  return NextResponse.json(body, { status: 200 });
}
