import type { MaskedIntegration } from "@/types";

export const DEFAULT_NOTION_DB_PRODUCTS_ID = "39982e954aa680eb9d9eea130fcf6a77";

export function isPlaceholderValue(raw: string | undefined): boolean {
  const value = raw?.trim() ?? "";
  if (!value) return true;
  const lower = value.toLowerCase();
  return (
    lower.includes("sua_nova_chave") ||
    lower.includes("cole_o_id") ||
    lower === "ntn_sua_nova_chave_aqui"
  );
}

export function isValidNotionId(raw: string | undefined): boolean {
  const value = raw?.trim() ?? "";
  if (!value || isPlaceholderValue(value)) return false;
  const normalized = value.replace(/-/g, "");
  return /^[0-9a-fA-F]{32}$/.test(normalized);
}

function normalizeNotionId(raw: string | undefined): string {
  return isValidNotionId(raw) ? raw!.trim() : "";
}

export function isMockMode(): boolean {
  if (process.env.USE_MOCK_DATA === "true") {
    return true;
  }
  if (process.env.USE_MOCK_DATA === "false") {
    return false;
  }
  const key = process.env.NOTION_API_KEY?.trim() ?? "";
  return !key || isPlaceholderValue(key);
}

export function getServerEnv() {
  const rawKey = process.env.NOTION_API_KEY?.trim() ?? "";
  const notionApiKey = isPlaceholderValue(rawKey) ? "" : rawKey;

  return {
    useMockData: isMockMode(),
    notionApiKey,
    notionDbProductsId:
      normalizeNotionId(process.env.NOTION_DB_PRODUCTS_ID) ||
      DEFAULT_NOTION_DB_PRODUCTS_ID,
    notionDbVideosId: normalizeNotionId(process.env.NOTION_DB_VIDEOS_ID),
    notionDbChannelsId: normalizeNotionId(process.env.NOTION_DB_CHANNELS_ID),
    hermesApiUrl: (
      process.env.HERMES_API_URL?.trim() || "http://127.0.0.1:8642"
    ).replace(/\/+$/, ""),
    hermesApiKey: process.env.HERMES_API_KEY?.trim() ?? "",
    hermesModel: process.env.HERMES_MODEL?.trim() || "hermes",
    n8nWebhookBaseUrl: (
      process.env.N8N_WEBHOOK_BASE_URL?.trim() ||
      "http://127.0.0.1:5678/webhook"
    ).replace(/\/+$/, ""),
    n8nWebhookSecret: process.env.N8N_WEBHOOK_SECRET?.trim() ?? "",
    groqApiKey: process.env.GROQ_API_KEY?.trim() ?? "",
    r2PublicUrl: process.env.CLOUDFLARE_R2_PUBLIC_URL?.trim() ?? "",
  };
}

function maskSecret(raw: string | undefined): string {
  const value = raw?.trim() ?? "";
  if (!value) return "Não configurado";
  if (isPlaceholderValue(value)) return "Não configurado (placeholder)";
  if (value.length <= 8) return "••••••••";
  return `${value.slice(0, 4)}••••••${value.slice(-4)}`;
}

function maskUrl(raw: string | undefined): string {
  const value = raw?.trim() ?? "";
  if (!value) return "Não configurado";
  try {
    const parsed = new URL(value);
    return `${parsed.protocol}//${parsed.host}${parsed.pathname === "/" ? "" : parsed.pathname}`;
  } catch {
    return value;
  }
}

export function getMaskedIntegrations(): MaskedIntegration[] {
  const env = process.env;
  const productsDbId =
    normalizeNotionId(env.NOTION_DB_PRODUCTS_ID) ||
    DEFAULT_NOTION_DB_PRODUCTS_ID;
  const videosDbRaw = env.NOTION_DB_VIDEOS_ID;
  const channelsDbRaw = env.NOTION_DB_CHANNELS_ID;

  return [
    {
      key: "USE_MOCK_DATA",
      label: "Modo de Operação",
      configured: true,
      preview: isMockMode() ? "true (Mock ativo)" : "false (Produção)",
      category: "Modo",
    },
    {
      key: "NOTION_API_KEY",
      label: "Notion Integration Token",
      configured:
        Boolean(env.NOTION_API_KEY?.trim()) &&
        !isPlaceholderValue(env.NOTION_API_KEY),
      preview: maskSecret(env.NOTION_API_KEY),
      category: "Database",
    },
    {
      key: "NOTION_DB_PRODUCTS_ID",
      label: "Notion DB — Produtos Shopee",
      configured: Boolean(productsDbId),
      preview: maskSecret(productsDbId),
      category: "Database",
    },
    {
      key: "NOTION_DB_VIDEOS_ID",
      label: "Notion DB — Fila de Vídeos",
      configured: isValidNotionId(videosDbRaw),
      preview: maskSecret(videosDbRaw),
      category: "Database",
    },
    {
      key: "NOTION_DB_CHANNELS_ID",
      label: "Notion DB — Canais",
      configured: isValidNotionId(channelsDbRaw),
      preview: maskSecret(channelsDbRaw),
      category: "Database",
    },
    {
      key: "HERMES_API_URL",
      label: "Hermes Agent Gateway URL",
      configured: Boolean(env.HERMES_API_URL?.trim()),
      preview: maskUrl(env.HERMES_API_URL),
      category: "AI & Voice",
    },
    {
      key: "HERMES_API_KEY",
      label: "Hermes Gateway Bearer Key",
      configured: Boolean(env.HERMES_API_KEY?.trim()),
      preview: maskSecret(env.HERMES_API_KEY),
      category: "AI & Voice",
    },
    {
      key: "GROQ_API_KEY",
      label: "Groq Whisper API Key",
      configured: Boolean(env.GROQ_API_KEY?.trim()),
      preview: maskSecret(env.GROQ_API_KEY),
      category: "AI & Voice",
    },
    {
      key: "N8N_WEBHOOK_BASE_URL",
      label: "n8n Webhook Base URL",
      configured: Boolean(env.N8N_WEBHOOK_BASE_URL?.trim()),
      preview: maskUrl(env.N8N_WEBHOOK_BASE_URL),
      category: "Automação",
    },
    {
      key: "N8N_WEBHOOK_SECRET",
      label: "n8n X-OrqueOps-Secret",
      configured: Boolean(env.N8N_WEBHOOK_SECRET?.trim()),
      preview: maskSecret(env.N8N_WEBHOOK_SECRET),
      category: "Automação",
    },
    {
      key: "CLOUDFLARE_R2_PUBLIC_URL",
      label: "Cloudflare R2 Public Bucket",
      configured: Boolean(env.CLOUDFLARE_R2_PUBLIC_URL?.trim()),
      preview: maskUrl(env.CLOUDFLARE_R2_PUBLIC_URL),
      category: "Storage",
    },
  ];
}
