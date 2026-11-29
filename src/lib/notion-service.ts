import { Client, isFullPage } from "@notionhq/client";
import type {
  CreatePageParameters,
  PageObjectResponse,
  UpdatePageParameters,
} from "@notionhq/client/build/src/api-endpoints";
import { getServerEnv, isMockMode } from "@/lib/env";
import { getMockStore } from "@/lib/mock-store";
import type {
  Channel,
  ChannelPlatform,
  ChannelStatus,
  ChannelType,
  HealthServiceCheck,
  MediaType,
  OpsKpiSummary,
  ProductStatus,
  RadarCutoffRules,
  ShopeeProduct,
  VideoJob,
  VideoJobStatus,
  VideoType,
} from "@/types";

export interface ProductFilters {
  search?: string;
  minProfit?: number;
  minCommissionPct?: number;
  minSales?: number;
  status?: ProductStatus | "all";
  sortBy?: "profit_desc" | "sales_desc" | "commission_desc" | "discount_desc";
}

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

interface NotionStatusSchema {
  key: string;
  type: "status" | "select";
  options: string[];
}

interface NotionCacheState {
  products?: CacheEntry<ShopeeProduct[]>;
  videos?: CacheEntry<VideoJob[]>;
  channels?: CacheEntry<Channel[]>;
  videosStatusSchema?: CacheEntry<NotionStatusSchema | null>;
  inflightProducts?: Promise<ShopeeProduct[]>;
  inflightVideos?: Promise<VideoJob[]>;
  inflightChannels?: Promise<Channel[]>;
  radarRules?: RadarCutoffRules;
}

declare global {
  var __orqueopsNotionCache: NotionCacheState | undefined;
  var __orqueopsNotionClient:
    | { apiKey: string; client: Client }
    | undefined;
}

const CACHE_TTL_MS = 120_000;
const MAX_PRODUCTS_LIMIT = 100;
const NOTION_TEXT_CHUNK = 1950;

function getCacheState(): NotionCacheState {
  if (!globalThis.__orqueopsNotionCache) {
    globalThis.__orqueopsNotionCache = {};
  }
  return globalThis.__orqueopsNotionCache;
}

export function invalidateNotionCache(
  scope: "products" | "videos" | "channels" | "all" = "all",
): void {
  const cache = getCacheState();
  if (scope === "products" || scope === "all") {
    delete cache.products;
    delete cache.inflightProducts;
  }
  if (scope === "videos" || scope === "all") {
    delete cache.videos;
    delete cache.inflightVideos;
    delete cache.videosStatusSchema;
  }
  if (scope === "channels" || scope === "all") {
    delete cache.channels;
    delete cache.inflightChannels;
  }
}

function extractNotionErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === "object") {
    const record = err as { body?: unknown; message?: unknown };
    if (typeof record.body === "string") {
      try {
        const parsed = JSON.parse(record.body) as { message?: unknown };
        if (typeof parsed.message === "string" && parsed.message.trim()) {
          return parsed.message.trim();
        }
      } catch {
        // ignora parse inválido
      }
    } else if (record.body && typeof record.body === "object") {
      const msg = (record.body as { message?: unknown }).message;
      if (typeof msg === "string" && msg.trim()) {
        return msg.trim();
      }
    }
    if (typeof record.message === "string" && record.message.trim()) {
      return record.message.trim();
    }
  }
  return fallback;
}

function getNotionClient(): Client {
  const { notionApiKey } = getServerEnv();
  if (!notionApiKey) {
    throw new Error("NOTION_API_KEY não configurada no servidor.");
  }
  if (
    !globalThis.__orqueopsNotionClient ||
    globalThis.__orqueopsNotionClient.apiKey !== notionApiKey
  ) {
    globalThis.__orqueopsNotionClient = {
      apiKey: notionApiKey,
      client: new Client({ auth: notionApiKey, timeoutMs: 8000 }),
    };
  }
  return globalThis.__orqueopsNotionClient.client;
}

// ----------------------------------------------------------------------------
// Helpers de extração segura de propriedades Notion
// ----------------------------------------------------------------------------

type NotionProp = PageObjectResponse["properties"][string];

function getProp(
  page: PageObjectResponse,
  ...names: string[]
): NotionProp | undefined {
  for (const name of names) {
    if (name in page.properties) {
      return page.properties[name];
    }
  }
  return undefined;
}

function extractText(prop: NotionProp | undefined): string {
  if (!prop) return "";
  if (prop.type === "title") {
    return prop.title.map((t) => t.plain_text).join("").trim();
  }
  if (prop.type === "rich_text") {
    return prop.rich_text.map((t) => t.plain_text).join("").trim();
  }
  if (prop.type === "url") {
    return (prop.url ?? "").trim();
  }
  if (prop.type === "select") {
    return (prop.select?.name ?? "").trim();
  }
  if (prop.type === "status") {
    return (prop.status?.name ?? "").trim();
  }
  if (prop.type === "files" && prop.files.length > 0) {
    const first = prop.files[0];
    if (first.type === "external") return first.external.url;
    if (first.type === "file") return first.file.url;
  }
  if (prop.type === "number" && prop.number !== null) {
    return String(prop.number);
  }
  return "";
}

function parseBrNumberString(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return 0;

  let cleaned = trimmed.replace(",", ".").replace(/[^0-9.-]/g, "");
  // Caso haja separador de milhar + decimal (ex: 1.289.90), mantém apenas o último ponto
  const dots = cleaned.match(/\./g);
  if (dots && dots.length > 1) {
    const lastDot = cleaned.lastIndexOf(".");
    cleaned =
      cleaned.slice(0, lastDot).replace(/\./g, "") + cleaned.slice(lastDot);
  }

  const parsed = parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function parseNotionNumber(prop: NotionProp | undefined): number {
  if (!prop) return 0;
  if (prop.type === "number") {
    const val = Number(prop.number || 0);
    return Number.isFinite(val) ? val : 0;
  }
  if (prop.type === "rich_text") {
    const text = prop.rich_text.map((t) => t.plain_text).join("");
    return parseBrNumberString(text);
  }
  if (prop.type === "formula") {
    if (prop.formula.type === "number") {
      const val = Number(prop.formula.number || 0);
      return Number.isFinite(val) ? val : 0;
    }
    if (prop.formula.type === "string" && prop.formula.string) {
      return parseBrNumberString(prop.formula.string);
    }
  }
  if (prop.type === "title") {
    const text = prop.title.map((t) => t.plain_text).join("");
    return parseBrNumberString(text);
  }
  return 0;
}

function extractSelect(prop: NotionProp | undefined, fallback = ""): string {
  if (!prop) return fallback;
  if (prop.type === "select") {
    return (prop.select?.name ?? "").trim() || fallback;
  }
  if (prop.type === "status") {
    return (prop.status?.name ?? "").trim() || fallback;
  }
  if (prop.type === "rich_text") {
    return extractText(prop) || fallback;
  }
  return fallback;
}

function extractMultiSelect(prop: NotionProp | undefined): string {
  if (!prop) return "";
  if (prop.type === "multi_select") {
    return prop.multi_select
      .map((item) => item.name.trim())
      .filter(Boolean)
      .join(", ");
  }
  return extractText(prop);
}

function normalizePlatformLabel(raw: string): string {
  const clean = raw.replace(/,/g, " ").trim();
  const lower = clean
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (!clean) return "";
  if (lower === "youtube" || lower === "youtube shorts") {
    return "YouTube Shorts";
  }
  if (lower === "instagram" || lower === "instagram reels") {
    return "Instagram Reels";
  }
  if (lower === "shopee" || lower === "shopee video") {
    return "Shopee Vídeo";
  }
  return clean;
}

function toNotionPlatforms(
  raw?: string | string[] | null,
): Array<{ name: string }> {
  const parts = Array.isArray(raw)
    ? raw
    : (raw ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

  const unique = Array.from(
    new Set(parts.map(normalizePlatformLabel).filter(Boolean)),
  );

  if (unique.length === 0) {
    return [{ name: "Shopee Vídeo" }];
  }
  return unique.map((name) => ({ name }));
}

function extractCategories(prop: NotionProp | undefined): string {
  if (!prop) return "geral";
  if (prop.type === "multi_select") {
    const joined = prop.multi_select
      .map((item) => item.name.trim())
      .filter(Boolean)
      .join(", ");
    return joined || "geral";
  }
  if (prop.type === "select") {
    return (prop.select?.name ?? "").trim() || "geral";
  }
  if (prop.type === "rich_text") {
    return extractText(prop) || "geral";
  }
  return extractText(prop) || "geral";
}

function extractProductStatusRaw(prop: NotionProp | undefined): string {
  if (!prop) return "Pendente";
  if (prop.type === "status") {
    return (prop.status?.name ?? "").trim() || "Pendente";
  }
  if (prop.type === "select") {
    return (prop.select?.name ?? "").trim() || "Pendente";
  }
  if (prop.type === "rich_text") {
    return extractText(prop) || "Pendente";
  }
  return "Pendente";
}

function toRichTextChunks(value: string): Array<{ text: { content: string } }> {
  const clean = value ?? "";
  if (!clean) return [];
  const chunks: Array<{ text: { content: string } }> = [];
  for (let i = 0; i < clean.length; i += NOTION_TEXT_CHUNK) {
    chunks.push({
      text: { content: clean.slice(i, i + NOTION_TEXT_CHUNK) },
    });
  }
  return chunks;
}

const PRODUCT_STATUS_TO_NOTION: Record<ProductStatus, string> = {
  radar: "Pendente",
  na_fila: "Na Fila",
  publicado: "Publicado",
  ignorado: "Ignorado",
};

function normalizeProductStatus(raw: string): ProductStatus {
  const clean = raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (clean === "na fila" || clean === "na_fila") return "na_fila";
  if (clean === "publicado") return "publicado";
  if (clean === "ignorado") return "ignorado";
  if (clean === "pendente" || clean === "radar") return "radar";
  return "radar";
}

function normalizeMediaType(raw: string): MediaType {
  const lower = raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (lower === "imagem" || lower === "image") return "imagem";
  return "video";
}

function normalizeVideoStatus(raw: string): VideoJobStatus {
  const clean = raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (
    clean === "pendente" ||
    clean === "pending_approval" ||
    clean === "nao iniciada" ||
    clean === "queued"
  ) {
    return "pending_approval";
  }
  if (
    clean === "renderizando" ||
    clean === "rendering" ||
    clean === "em andamento"
  ) {
    return "rendering";
  }
  if (clean === "aprovado" || clean === "approved" || clean === "agendado") {
    return "approved";
  }
  if (
    clean === "publicado" ||
    clean === "published" ||
    clean === "concluido" ||
    clean === "ativo"
  ) {
    return "published";
  }
  if (
    clean === "rejeitado" ||
    clean === "rejected" ||
    clean === "pausado" ||
    clean === "descartado"
  ) {
    return "rejected";
  }
  if (clean === "failed" || clean === "falhou") {
    return "failed";
  }
  return "pending_approval";
}

const VIDEO_STATUS_TO_NOTION: Record<VideoJobStatus, string> = {
  queued: "pendente",
  pending_approval: "pendente",
  rendering: "renderizando",
  approved: "aprovado",
  published: "publicado",
  rejected: "rejeitado",
  failed: "rejeitado",
};

const VIDEO_STATUS_SYNONYMS: Record<VideoJobStatus, string[]> = {
  published: [
    "publicado",
    "published",
    "postado",
    "concluido",
    "aprovado",
    "done",
  ],
  approved: ["aprovado", "approved", "agendado", "publicado", "concluido"],
  rendering: [
    "renderizando",
    "rendering",
    "em andamento",
    "em progresso",
    "in progress",
    "processando",
    "refacao",
    "pendente",
  ],
  pending_approval: [
    "pendente",
    "pending",
    "pending_approval",
    "aguardando aprovacao",
    "nao iniciada",
    "not started",
    "em revisao",
  ],
  queued: ["na fila", "queued", "pendente", "nao iniciada", "not started"],
  rejected: [
    "rejeitado",
    "rejected",
    "descartado",
    "cancelado",
    "arquivado",
  ],
  failed: ["falhou", "failed", "erro", "rejeitado", "pendente"],
};

async function getVideosStatusSchema(): Promise<NotionStatusSchema | null> {
  const env = getServerEnv();
  if (!env.notionDbVideosId || !env.notionApiKey) {
    return null;
  }

  const cache = getCacheState();
  const now = Date.now();
  if (cache.videosStatusSchema && cache.videosStatusSchema.expiresAt > now) {
    return cache.videosStatusSchema.data;
  }

  try {
    const notion = getNotionClient();
    const db = await notion.databases.retrieve({
      database_id: env.notionDbVideosId,
    });
    if (!("properties" in db)) {
      return null;
    }

    const entries = Object.entries(db.properties);
    const statusEntry =
      entries.find(
        ([key, prop]) =>
          normalizePropKey(key) === "status" &&
          (prop.type === "status" || prop.type === "select"),
      ) ??
      entries.find(([, prop]) => prop.type === "status") ??
      null;

    if (!statusEntry) {
      cache.videosStatusSchema = { data: null, expiresAt: now + CACHE_TTL_MS };
      return null;
    }

    const [key, prop] = statusEntry;
    let schema: NotionStatusSchema | null = null;
    if (prop.type === "status") {
      schema = {
        key,
        type: "status",
        options: prop.status.options.map((o) => o.name).filter(Boolean),
      };
    } else if (prop.type === "select") {
      schema = {
        key,
        type: "select",
        options: prop.select.options.map((o) => o.name).filter(Boolean),
      };
    }

    cache.videosStatusSchema = {
      data: schema,
      expiresAt: now + CACHE_TTL_MS,
    };
    return schema;
  } catch {
    return null;
  }
}

async function resolveNotionVideoStatusProperty(
  target: VideoJobStatus,
): Promise<{
  key: string;
  value: { status: { name: string } } | { select: { name: string } };
}> {
  const schema = await getVideosStatusSchema();
  if (schema && schema.options.length > 0) {
    const synonyms = VIDEO_STATUS_SYNONYMS[target] ?? [];
    let matched: string | undefined;

    for (const synonym of synonyms) {
      matched = schema.options.find(
        (opt) => normalizePropKey(opt) === synonym,
      );
      if (matched) break;
    }

    const chosen = matched ?? schema.options[0];
    return {
      key: schema.key,
      value:
        schema.type === "select"
          ? { select: { name: chosen } }
          : { status: { name: chosen } },
    };
  }

  return {
    key: "Status",
    value: { status: { name: VIDEO_STATUS_TO_NOTION[target] } },
  };
}

function normalizePlatform(raw: string): ChannelPlatform {
  return raw.trim().toLowerCase().includes("instagram")
    ? "instagram"
    : "youtube";
}

function normalizeChannelStatus(raw: string): ChannelStatus {
  const clean = raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (clean === "pausado" || clean === "paused") return "paused";
  if (clean === "warning" || clean === "atencao" || clean === "nao iniciada") {
    return "warning";
  }
  return "active";
}

const CHANNEL_STATUS_TO_NOTION: Record<ChannelStatus, string> = {
  active: "Ativo",
  warning: "Não iniciada",
  paused: "Pausado",
};

// ----------------------------------------------------------------------------
// Mappers Notion Page -> Domínio OrqueOps
// ----------------------------------------------------------------------------

function mapNotionPageToProduct(page: PageObjectResponse): ShopeeProduct {
  const itemId =
    extractText(getProp(page, "ID do Produto")) || page.id;
  const productName = extractText(getProp(page, "Nome")) || "Produto Shopee";
  const imageUrl = extractText(getProp(page, "Imagem"));
  const offerLink = extractText(getProp(page, "Link Afiliado"));
  const priceMin = parseNotionNumber(getProp(page, "Preço", "Preco"));
  const rawCommission = parseNotionNumber(
    getProp(page, "Comissao", "Comissão"),
  );
  const commissionRate =
    rawCommission > 1 ? rawCommission / 100 : rawCommission;
  const estimatedProfit = Number(
    ((priceMin || 0) * (commissionRate || 0)).toFixed(2),
  );
  const rawDiscount = parseNotionNumber(getProp(page, "Desconto"));
  const priceDiscountRate =
    rawDiscount > 0 && rawDiscount < 1
      ? Math.round(rawDiscount * 100)
      : Math.round(rawDiscount);
  const sales = Math.round(parseNotionNumber(getProp(page, "Vendas")));
  const ratingStar = parseNotionNumber(getProp(page, "Nota"));
  const categoryKeyword = extractCategories(
    getProp(page, "Categorias", "Categoria"),
  );
  const status = normalizeProductStatus(
    extractProductStatusRaw(getProp(page, "Status")),
  );

  return {
    notion_page_id: page.id,
    item_id: itemId,
    product_name: productName,
    category_keyword: categoryKeyword,
    price_min: priceMin,
    price_discount_rate: priceDiscountRate,
    commission_rate: commissionRate,
    estimated_profit: estimatedProfit,
    sales,
    rating_star: ratingStar,
    shop_name: categoryKeyword ? `Shopee • ${categoryKeyword}` : "Shopee Brasil",
    image_url: imageUrl,
    offer_link: offerLink,
    status,
    updated_at: page.last_edited_time,
  };
}

function mapNotionPageToVideo(page: PageObjectResponse): VideoJob {
  const title =
    extractText(getProp(page, "Titulo", "Título")) || "Vídeo sem título";
  const status = normalizeVideoStatus(
    extractSelect(getProp(page, "Status"), "pendente"),
  );
  const mediaType = normalizeMediaType(
    extractSelect(getProp(page, "Tipo"), "Vídeo"),
  );
  const channelName =
    extractMultiSelect(getProp(page, "Plataforma")) || "Shopee Vídeo";
  const productItemId = extractText(getProp(page, "ID do Produto")) || null;
  const affiliateShortLink =
    extractText(getProp(page, "Link Afiliado")) || null;
  const subId = extractText(getProp(page, "SubID")) || null;
  const description = extractText(getProp(page, "Roteiro"));
  const mediaUrl = extractText(getProp(page, "URL Midia")) || null;
  const feedbackNotes = extractText(getProp(page, "Notas Refacao")) || null;
  const priceProp =
    getProp(page, "Preco", "Preço", "Preco Min", "Preço Min", "Price") ??
    Object.entries(page.properties).find(([key]) =>
      /^pre[cç]o|^price/i.test(key),
    )?.[1];
  const rawVideoPrice = parseNotionNumber(priceProp);
  const priceMin = rawVideoPrice > 0 ? rawVideoPrice : null;
  const tagsProp = getProp(page, "Hashtags");
  const tags =
    tagsProp?.type === "multi_select"
      ? tagsProp.multi_select.map((item) => item.name.trim()).filter(Boolean)
      : extractText(tagsProp)
          .split(/[\s,]+/)
          .map((t) => t.trim())
          .filter(Boolean);

  return {
    id: page.id,
    product_item_id: productItemId,
    channel_id: channelName,
    channel_name: channelName,
    video_type: "shopee_short",
    media_type: mediaType,
    post_image_url: mediaType === "imagem" ? mediaUrl : null,
    template_name: "Oferta Relâmpago",
    status,
    video_url: mediaType === "video" ? mediaUrl : null,
    thumbnail_url: mediaUrl,
    title,
    description,
    tags,
    affiliate_short_link: affiliateShortLink,
    sub_id: subId,
    price_min: priceMin,
    feedback_notes: feedbackNotes,
    scheduled_for: null,
    published_at: status === "published" ? page.last_edited_time : null,
    created_at: page.created_time,
    updated_at: page.last_edited_time,
  };
}

function mapNotionPageToChannel(page: PageObjectResponse): Channel {
  const name = extractText(getProp(page, "Nome")) || "Canal sem nome";
  const platform = normalizePlatform(
    extractSelect(getProp(page, "Plataforma"), "youtube"),
  );
  const status = normalizeChannelStatus(
    extractSelect(getProp(page, "Status"), "Ativo"),
  );
  const dailyGoal = Math.round(
    parseNotionNumber(getProp(page, "Meta Diaria")),
  );
  const postedToday = Math.round(
    parseNotionNumber(getProp(page, "Postados Hoje")),
  );
  const defaultSubId =
    extractText(getProp(page, "SubID Padrao")) || "@canal";

  return {
    id: page.id,
    name,
    platform,
    channel_type: "shopee_offers",
    handle: defaultSubId,
    followers_count: dailyGoal,
    status,
    default_voice: null,
    weekly_videos_count: postedToday,
    created_at: page.created_time,
  };
}

// ----------------------------------------------------------------------------
// Leituras cruas com cache de 2min e paginação Notion
// ----------------------------------------------------------------------------

async function fetchAllNotionProducts(): Promise<ShopeeProduct[]> {
  const env = getServerEnv();
  if (!env.notionApiKey || !env.notionDbProductsId) {
    return [];
  }

  const cache = getCacheState();
  const now = Date.now();
  if (cache.products && cache.products.expiresAt > now) {
    return cache.products.data;
  }
  if (cache.inflightProducts) {
    return cache.inflightProducts;
  }

  const notion = getNotionClient();

  const promise = (async () => {
    const items: ShopeeProduct[] = [];
    let cursor: string | undefined;

    while (items.length < MAX_PRODUCTS_LIMIT) {
      const remaining = MAX_PRODUCTS_LIMIT - items.length;
      const response = await notion.databases.query({
        database_id: env.notionDbProductsId,
        page_size: Math.min(100, remaining),
        start_cursor: cursor,
        sorts: [{ timestamp: "last_edited_time", direction: "descending" }],
      });

      for (const row of response.results) {
        if (isFullPage(row)) {
          items.push(mapNotionPageToProduct(row));
          if (items.length >= MAX_PRODUCTS_LIMIT) break;
        }
      }

      if (!response.has_more || !response.next_cursor) break;
      cursor = response.next_cursor;
    }

    cache.products = {
      data: items,
      expiresAt: Date.now() + CACHE_TTL_MS,
    };
    return items;
  })();

  cache.inflightProducts = promise;
  try {
    return await promise;
  } finally {
    delete cache.inflightProducts;
  }
}

async function fetchAllNotionVideos(): Promise<VideoJob[]> {
  const env = getServerEnv();
  if (!env.notionDbVideosId) {
    return [];
  }

  const cache = getCacheState();
  const now = Date.now();
  if (cache.videos && cache.videos.expiresAt > now) {
    return cache.videos.data;
  }
  if (cache.inflightVideos) {
    return cache.inflightVideos;
  }

  const notion = getNotionClient();
  const promise = (async () => {
    const items: VideoJob[] = [];
    let cursor: string | undefined;

    while (items.length < 100) {
      const response = await notion.databases.query({
        database_id: env.notionDbVideosId,
        page_size: 100,
        start_cursor: cursor,
        sorts: [{ timestamp: "created_time", direction: "descending" }],
      });

      for (const row of response.results) {
        if (isFullPage(row)) {
          items.push(mapNotionPageToVideo(row));
        }
      }

      if (!response.has_more || !response.next_cursor) break;
      cursor = response.next_cursor;
    }

    cache.videos = {
      data: items,
      expiresAt: Date.now() + CACHE_TTL_MS,
    };
    return items;
  })();

  cache.inflightVideos = promise;
  try {
    return await promise;
  } finally {
    delete cache.inflightVideos;
  }
}

async function fetchAllNotionChannels(): Promise<Channel[]> {
  const env = getServerEnv();
  if (!env.notionDbChannelsId) {
    return [];
  }

  const cache = getCacheState();
  const now = Date.now();
  if (cache.channels && cache.channels.expiresAt > now) {
    return cache.channels.data;
  }
  if (cache.inflightChannels) {
    return cache.inflightChannels;
  }

  const notion = getNotionClient();
  const promise = (async () => {
    const items: Channel[] = [];
    let cursor: string | undefined;

    while (items.length < 100) {
      const response = await notion.databases.query({
        database_id: env.notionDbChannelsId,
        page_size: 100,
        start_cursor: cursor,
        sorts: [{ timestamp: "created_time", direction: "ascending" }],
      });

      for (const row of response.results) {
        if (isFullPage(row)) {
          items.push(mapNotionPageToChannel(row));
        }
      }

      if (!response.has_more || !response.next_cursor) break;
      cursor = response.next_cursor;
    }

    cache.channels = {
      data: items,
      expiresAt: Date.now() + CACHE_TTL_MS,
    };
    return items;
  })();

  cache.inflightChannels = promise;
  try {
    return await promise;
  } finally {
    delete cache.inflightChannels;
  }
}

// ----------------------------------------------------------------------------
// Filtros e API Pública do Service
// ----------------------------------------------------------------------------

function applyProductFilters(
  items: ShopeeProduct[],
  filters?: ProductFilters,
): ShopeeProduct[] {
  let result = [...items];

  if (filters?.status && filters.status !== "all") {
    result = result.filter((p) => p.status === filters.status);
  }
  if (filters?.search?.trim()) {
    const q = filters.search.trim().toLowerCase();
    result = result.filter(
      (p) =>
        p.product_name.toLowerCase().includes(q) ||
        p.category_keyword.toLowerCase().includes(q) ||
        p.shop_name.toLowerCase().includes(q),
    );
  }
  if (typeof filters?.minProfit === "number" && filters.minProfit > 0) {
    result = result.filter((p) => p.estimated_profit >= filters.minProfit!);
  }
  if (
    typeof filters?.minCommissionPct === "number" &&
    filters.minCommissionPct > 0
  ) {
    result = result.filter(
      (p) => p.commission_rate * 100 >= filters.minCommissionPct!,
    );
  }
  if (typeof filters?.minSales === "number" && filters.minSales > 0) {
    result = result.filter((p) => p.sales >= filters.minSales!);
  }

  const sortBy = filters?.sortBy ?? "profit_desc";
  result.sort((a, b) => {
    switch (sortBy) {
      case "sales_desc":
        return b.sales - a.sales;
      case "commission_desc":
        return b.commission_rate - a.commission_rate;
      case "discount_desc":
        return b.price_discount_rate - a.price_discount_rate;
      case "profit_desc":
      default:
        return b.estimated_profit - a.estimated_profit;
    }
  });

  return result;
}

export async function getProducts(
  filters?: ProductFilters,
): Promise<ShopeeProduct[]> {
  if (isMockMode()) {
    return applyProductFilters(getMockStore().products, filters);
  }

  const all = await fetchAllNotionProducts();
  return applyProductFilters(all, filters);
}

export async function getProductById(
  pageIdOrItemId: string,
): Promise<ShopeeProduct | null> {
  const products = await getProducts({ status: "all" });
  return (
    products.find(
      (p) =>
        p.notion_page_id === pageIdOrItemId || p.item_id === pageIdOrItemId,
    ) ?? null
  );
}

export async function updateProductStatus(
  pageIdOrItemId: string,
  status: ProductStatus,
): Promise<ShopeeProduct | null> {
  if (isMockMode()) {
    const store = getMockStore();
    const target = store.products.find(
      (p) =>
        p.notion_page_id === pageIdOrItemId || p.item_id === pageIdOrItemId,
    );
    if (!target) return null;
    target.status = status;
    target.updated_at = new Date().toISOString();
    return { ...target };
  }

  const existing = await getProductById(pageIdOrItemId);
  const pageId = existing?.notion_page_id ?? pageIdOrItemId;

  const notion = getNotionClient();
  const updated = await notion.pages.update({
    page_id: pageId,
    properties: {
      Status: {
        status: { name: PRODUCT_STATUS_TO_NOTION[status] },
      },
    },
  });

  invalidateNotionCache("products");

  if (isFullPage(updated)) {
    return mapNotionPageToProduct(updated);
  }
  return existing ? { ...existing, status } : null;
}

export async function syncMockOffers(): Promise<{
  syncedCount: number;
  products: ShopeeProduct[];
}> {
  const store = getMockStore();
  const now = new Date().toISOString();

  const flashId = "shp-901248199";
  if (!store.products.some((p) => p.item_id === flashId)) {
    store.products.unshift({
      notion_page_id: "notion-prod-99",
      item_id: flashId,
      product_name:
        "Cafeteira Expresso Portátil 20 Bar USB-C Cápsula & Pó Viagem",
      category_keyword: "cozinha",
      price_min: 199.9,
      price_discount_rate: 45,
      commission_rate: 0.16,
      estimated_profit: 31.98,
      sales: 3410,
      rating_star: 4.9,
      shop_name: "Barista Express BR",
      image_url: "/mock-products/p06.svg",
      offer_link: "https://shope.ee/af-cafeteira-portatil-demo",
      status: "radar",
      updated_at: now,
    });
  } else {
    store.products = store.products.map((p) =>
      p.status === "radar" ? { ...p, updated_at: now } : p,
    );
  }

  const radarList = store.products.filter((p) => p.status === "radar");
  return {
    syncedCount: radarList.length,
    products: radarList,
  };
}

export async function getChannels(
  channelType?: ChannelType,
): Promise<Channel[]> {
  if (isMockMode()) {
    const store = getMockStore();
    const list = channelType
      ? store.channels.filter((c) => c.channel_type === channelType)
      : store.channels;

    return list.map((ch) => {
      const recentJobs = store.videoJobs.filter(
        (j) =>
          (j.channel_id === ch.id || j.channel_name === ch.name) &&
          (j.status === "published" || j.status === "approved"),
      ).length;
      return {
        ...ch,
        weekly_videos_count: (ch.weekly_videos_count ?? 0) + recentJobs,
      };
    });
  }

  const [channels, videos] = await Promise.all([
    fetchAllNotionChannels(),
    fetchAllNotionVideos(),
  ]);

  const sevenDaysAgo = Date.now() - 7 * 86400_000;
  const filtered = channelType
    ? channels.filter((c) => c.channel_type === channelType)
    : channels;

  return filtered.map((ch) => {
    const weekly = videos.filter((v) => {
      const createdTs = new Date(v.created_at).getTime();
      const matchChannel =
        v.channel_name.toLowerCase() === ch.name.toLowerCase() ||
        v.channel_id === ch.id;
      return (
        matchChannel &&
        (v.status === "published" || v.status === "approved") &&
        createdTs >= sevenDaysAgo
      );
    }).length;
    return { ...ch, weekly_videos_count: weekly };
  });
}

export interface CreateChannelInput {
  name: string;
  platform: ChannelPlatform;
  channel_type?: ChannelType;
  handle: string;
  followers_count: number;
  status: ChannelStatus;
  default_voice?: string | null;
  daily_goal?: number;
  posted_today?: number;
  default_sub_id?: string | null;
}

export async function createChannel(
  input: CreateChannelInput,
): Promise<Channel> {
  if (isMockMode()) {
    const store = getMockStore();
    store.seq += 1;
    const channel: Channel = {
      id: `ch-${input.platform}-${store.seq}`,
      name: input.name,
      platform: input.platform,
      channel_type: input.channel_type ?? "shopee_offers",
      handle: input.default_sub_id ?? input.handle,
      followers_count: input.daily_goal ?? input.followers_count,
      status: input.status,
      default_voice: input.default_voice ?? null,
      weekly_videos_count: input.posted_today ?? 0,
      created_at: new Date().toISOString(),
    };
    store.channels.push(channel);
    return { ...channel };
  }

  const env = getServerEnv();
  if (!env.notionDbChannelsId) {
    throw new Error("NOTION_DB_CHANNELS_ID não configurado.");
  }

  const notion = getNotionClient();
  const created = await notion.pages.create({
    parent: { database_id: env.notionDbChannelsId },
    properties: {
      Nome: { title: toRichTextChunks(input.name) },
      Plataforma: {
        select: {
          name: input.platform === "instagram" ? "Instagram" : "YouTube",
        },
      },
      Status: {
        status: { name: CHANNEL_STATUS_TO_NOTION[input.status] },
      },
      "Meta Diaria": {
        number: input.daily_goal ?? input.followers_count ?? 0,
      },
      "Postados Hoje": {
        number: input.posted_today ?? 0,
      },
      "SubID Padrao": {
        rich_text: toRichTextChunks(input.default_sub_id ?? input.handle ?? ""),
      },
    },
  });

  invalidateNotionCache("channels");

  if (isFullPage(created)) {
    return mapNotionPageToChannel(created);
  }
  throw new Error("Resposta inesperada do Notion ao criar canal.");
}

export async function updateChannel(
  id: string,
  patch: Partial<CreateChannelInput>,
): Promise<Channel | null> {
  if (isMockMode()) {
    const store = getMockStore();
    const target = store.channels.find((c) => c.id === id);
    if (!target) return null;
    Object.assign(target, patch);
    return { ...target };
  }

  const properties: UpdatePageParameters["properties"] = {};
  if (patch.name !== undefined) {
    properties.Nome = { title: toRichTextChunks(patch.name) };
  }
  if (patch.platform !== undefined) {
    properties.Plataforma = {
      select: {
        name: patch.platform === "instagram" ? "Instagram" : "YouTube",
      },
    };
  }
  if (patch.status !== undefined) {
    properties.Status = {
      status: { name: CHANNEL_STATUS_TO_NOTION[patch.status] },
    };
  }
  if (patch.daily_goal !== undefined || patch.followers_count !== undefined) {
    properties["Meta Diaria"] = {
      number: patch.daily_goal ?? patch.followers_count ?? 0,
    };
  }
  if (patch.posted_today !== undefined) {
    properties["Postados Hoje"] = { number: patch.posted_today };
  }
  if (patch.default_sub_id !== undefined || patch.handle !== undefined) {
    properties["SubID Padrao"] = {
      rich_text: toRichTextChunks(patch.default_sub_id ?? patch.handle ?? ""),
    };
  }

  const notion = getNotionClient();
  const updated = await notion.pages.update({
    page_id: id,
    properties,
  });

  invalidateNotionCache("channels");

  if (isFullPage(updated)) {
    return mapNotionPageToChannel(updated);
  }
  return null;
}

function hydrateVideos(
  jobs: VideoJob[],
  channels: Channel[],
  products: ShopeeProduct[],
): VideoJob[] {
  return jobs.map((job) => {
    const matchedChannel =
      channels.find(
        (c) =>
          c.id === job.channel_id ||
          c.name.toLowerCase() === job.channel_name.toLowerCase(),
      ) ?? null;
    const matchedProduct = job.product_item_id
      ? products.find(
          (p) =>
            p.item_id === job.product_item_id ||
            p.notion_page_id === job.product_item_id,
        ) ?? null
      : null;

    const fallbackThumb = job.thumbnail_url ?? matchedProduct?.image_url ?? null;
    const resolvedAffiliateLink =
      job.affiliate_short_link || matchedProduct?.offer_link || null;

    return {
      ...job,
      tags: [...job.tags],
      affiliate_short_link: resolvedAffiliateLink,
      price_min: job.price_min ?? matchedProduct?.price_min ?? null,
      thumbnail_url: fallbackThumb,
      post_image_url:
        job.media_type === "imagem"
          ? job.post_image_url ?? fallbackThumb
          : job.post_image_url,
      channel_id: matchedChannel?.id ?? job.channel_id,
      channel: matchedChannel,
      product: matchedProduct,
    };
  });
}

export async function getVideoJobs(
  status?: VideoJobStatus | "all",
): Promise<VideoJob[]> {
  if (isMockMode()) {
    const store = getMockStore();
    const list =
      status && status !== "all"
        ? store.videoJobs.filter((j) => j.status === status)
        : store.videoJobs;

    const sorted = [...list].sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );
    return hydrateVideos(sorted, store.channels, store.products);
  }

  const [rawJobs, channels, products] = await Promise.all([
    fetchAllNotionVideos(),
    fetchAllNotionChannels(),
    fetchAllNotionProducts(),
  ]);

  const filtered =
    status && status !== "all"
      ? rawJobs.filter((j) => j.status === status)
      : rawJobs;

  return hydrateVideos(filtered, channels, products);
}

export async function getVideoJob(id: string): Promise<VideoJob | null> {
  const all = await getVideoJobs("all");
  return all.find((j) => j.id === id) ?? null;
}

export interface CreateVideoJobInput {
  product_item_id?: string | null;
  channel_id?: string;
  channel_name?: string;
  platforms?: string[];
  video_type?: VideoType;
  media_type?: MediaType;
  post_image_url?: string | null;
  template_name?: string;
  status?: VideoJobStatus;
  video_url?: string | null;
  thumbnail_url?: string | null;
  title: string;
  description: string;
  tags: string[];
  affiliate_short_link?: string | null;
  sub_id?: string | null;
  price_min?: number | null;
  feedback_notes?: string | null;
}

export async function createVideoJob(
  input: CreateVideoJobInput,
): Promise<VideoJob> {
  const mediaType: MediaType = input.media_type ?? "video";
  const postImageUrl =
    input.post_image_url ??
    (mediaType === "imagem"
      ? input.thumbnail_url ?? input.video_url ?? null
      : null);
  const templateName = input.template_name ?? "Oferta Relâmpago";

  if (isMockMode()) {
    const store = getMockStore();
    store.seq += 1;
    const now = new Date().toISOString();
    const id = `job-7f10a101-0000-4000-8000-${String(store.seq).padStart(12, "0")}`;
    const resolvedChannel = store.channels.find(
      (c) =>
        c.id === input.channel_id ||
        (input.channel_name &&
          c.name.toLowerCase() === input.channel_name.toLowerCase()),
    );
    const channelName =
      input.channel_name ?? resolvedChannel?.name ?? "Shopee Vídeo";

    const job: VideoJob = {
      id,
      product_item_id: input.product_item_id ?? null,
      channel_id: resolvedChannel?.id ?? input.channel_id ?? channelName,
      channel_name: channelName,
      video_type: input.video_type ?? "shopee_short",
      media_type: mediaType,
      post_image_url: postImageUrl,
      template_name: templateName,
      status: input.status ?? "pending_approval",
      video_url:
        mediaType === "video"
          ? input.video_url ?? `mock://preview/${id}`
          : input.video_url ?? null,
      thumbnail_url: input.thumbnail_url ?? postImageUrl ?? null,
      title: input.title,
      description: input.description,
      tags: input.tags,
      affiliate_short_link: input.affiliate_short_link ?? null,
      sub_id: input.sub_id ?? null,
      feedback_notes: input.feedback_notes ?? null,
      scheduled_for: null,
      published_at: null,
      created_at: now,
      updated_at: now,
    };
    store.videoJobs.unshift(job);
    const hydrated = await getVideoJob(id);
    return hydrated ?? job;
  }

  const env = getServerEnv();
  if (!env.notionDbVideosId) {
    throw new Error("NOTION_DB_VIDEOS_ID não configurado.");
  }

  const mediaUrl =
    mediaType === "imagem"
      ? postImageUrl ?? input.thumbnail_url ?? input.video_url ?? ""
      : input.video_url ?? input.thumbnail_url ?? "";

  const statusField = await resolveNotionVideoStatusProperty(
    input.status ?? "pending_approval",
  );

  const baseProperties: CreatePageParameters["properties"] = {
    Titulo: { title: toRichTextChunks(input.title) },
    [statusField.key]: statusField.value,
    Tipo: { select: { name: mediaType === "imagem" ? "Imagem" : "Vídeo" } },
    Plataforma: {
      multi_select: toNotionPlatforms(
        input.platforms ?? input.channel_name ?? input.channel_id,
      ),
    },
    "ID do Produto": {
      rich_text: toRichTextChunks(input.product_item_id ?? ""),
    },
    "Link Afiliado": {
      rich_text: toRichTextChunks(input.affiliate_short_link ?? ""),
    },
    SubID: { rich_text: toRichTextChunks(input.sub_id ?? "") },
    Roteiro: { rich_text: toRichTextChunks(input.description ?? "") },
    "URL Midia": { rich_text: toRichTextChunks(mediaUrl) },
    "Notas Refacao": {
      rich_text: toRichTextChunks(input.feedback_notes ?? ""),
    },
  };

  const extendedProperties: CreatePageParameters["properties"] = {
    ...baseProperties,
    Hashtags: { rich_text: toRichTextChunks(input.tags.join(", ")) },
  };

  const notion = getNotionClient();
  let created;
  try {
    created = await notion.pages.create({
      parent: { database_id: env.notionDbVideosId },
      properties: extendedProperties,
    });
  } catch (err) {
    const msg = extractNotionErrorMessage(err, "");
    if (msg.includes("Hashtags") && msg.includes("not a property")) {
      created = await notion.pages.create({
        parent: { database_id: env.notionDbVideosId },
        properties: baseProperties,
      });
    } else {
      throw new Error(msg || "Erro ao criar vídeo no Notion.");
    }
  }

  invalidateNotionCache("videos");

  if (isFullPage(created)) {
    const mapped = mapNotionPageToVideo(created);
    const [channels, products] = await Promise.all([
      fetchAllNotionChannels(),
      fetchAllNotionProducts(),
    ]);
    return hydrateVideos([mapped], channels, products)[0];
  }
  throw new Error("Resposta inesperada do Notion ao criar vídeo.");
}

export interface UpdateVideoJobPatch {
  channel_id?: string;
  channel_name?: string;
  platforms?: string[];
  status?: VideoJobStatus;
  title?: string;
  description?: string;
  tags?: string[];
  affiliate_short_link?: string | null;
  sub_id?: string | null;
  price_min?: number | null;
  feedback_notes?: string | null;
  video_url?: string | null;
  scheduled_for?: string | null;
  published_at?: string | null;
}

export async function archiveVideoJob(id: string): Promise<boolean> {
  if (isMockMode()) {
    const store = getMockStore();
    const index = store.videoJobs.findIndex((j) => j.id === id);
    if (index === -1) return false;
    store.videoJobs.splice(index, 1);
    return true;
  }

  const { notionApiKey } = getServerEnv();
  if (!notionApiKey) {
    throw new Error("NOTION_API_KEY não configurada no servidor.");
  }

  const res = await fetch(
    `https://api.notion.com/v1/pages/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${notionApiKey}`,
        "Content-Type": "application/json",
        "Notion-Version": "2022-06-28",
      },
      body: JSON.stringify({ archived: true }),
      cache: "no-store",
    },
  );

  const rawText = await res.text().catch(() => "");
  let parsed: { message?: string } = {};
  try {
    parsed = rawText ? (JSON.parse(rawText) as { message?: string }) : {};
  } catch {
    parsed = {};
  }

  if (!res.ok) {
    throw new Error(
      parsed.message || rawText || `Notion API retornou HTTP ${res.status}`,
    );
  }

  invalidateNotionCache("videos");
  return true;
}

function normalizePropKey(key: string): string {
  return key
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function findPagePropertyEntry(
  pageProps: PageObjectResponse["properties"] | null,
  candidates: string[],
  fallbackPattern?: RegExp,
): [string, PageObjectResponse["properties"][string]] | null {
  if (!pageProps) return null;
  const entries = Object.entries(pageProps);
  const normalizedCandidates = candidates.map(normalizePropKey);

  for (const candidate of normalizedCandidates) {
    const exact = entries.find(
      ([key]) => normalizePropKey(key) === candidate,
    );
    if (exact) return exact;
  }

  if (fallbackPattern) {
    const patternMatch = entries.find(([key]) => fallbackPattern.test(key));
    if (patternMatch) return patternMatch;
  }

  return null;
}

export async function updateVideoJob(
  id: string,
  patch: UpdateVideoJobPatch,
): Promise<VideoJob | null> {
  if (isMockMode()) {
    const store = getMockStore();
    const target = store.videoJobs.find((j) => j.id === id);
    if (!target) return null;
    if (patch.channel_id && !patch.channel_name) {
      const ch = store.channels.find((c) => c.id === patch.channel_id);
      if (ch) target.channel_name = ch.name;
    }
    Object.assign(target, patch, { updated_at: new Date().toISOString() });
    if (patch.status === "published" && target.product_item_id) {
      const prod = store.products.find(
        (p) => p.item_id === target.product_item_id,
      );
      if (prod) {
        prod.status = "publicado";
        prod.updated_at = new Date().toISOString();
      }
    }
    return getVideoJob(id);
  }

  if (patch.status === "rejected") {
    const existing = await getVideoJob(id);
    await archiveVideoJob(id);
    if (existing) {
      return {
        ...existing,
        status: "rejected",
        feedback_notes: patch.feedback_notes ?? existing.feedback_notes,
        updated_at: new Date().toISOString(),
      };
    }
    return null;
  }

  const notion = getNotionClient();
  let retrievedPage: PageObjectResponse | null = null;
  let pageProps: PageObjectResponse["properties"] | null = null;
  try {
    const retrieved = await notion.pages.retrieve({ page_id: id });
    if (isFullPage(retrieved)) {
      retrievedPage = retrieved;
      pageProps = retrieved.properties;
    }
  } catch {
    retrievedPage = null;
    pageProps = null;
  }

  const properties: UpdatePageParameters["properties"] = {};
  if (patch.title !== undefined) {
    const titleEntry =
      findPagePropertyEntry(pageProps, ["Titulo", "Título"]) ??
      (pageProps
        ? Object.entries(pageProps).find(([, prop]) => prop.type === "title") ??
          null
        : null);
    const titleKey = titleEntry?.[0] ?? "Titulo";
    properties[titleKey] = { title: toRichTextChunks(patch.title) };
  }
  if (patch.status !== undefined) {
    const statusField = await resolveNotionVideoStatusProperty(patch.status);
    properties[statusField.key] = statusField.value;
  }
  if (patch.platforms !== undefined || patch.channel_name !== undefined) {
    properties.Plataforma = {
      multi_select: toNotionPlatforms(patch.platforms ?? patch.channel_name),
    };
  } else if (patch.channel_id !== undefined) {
    const channels = await fetchAllNotionChannels();
    const matched = channels.find((c) => c.id === patch.channel_id);
    properties.Plataforma = {
      multi_select: toNotionPlatforms(matched?.name ?? patch.channel_id),
    };
  }
  if (patch.description !== undefined) {
    properties.Roteiro = { rich_text: toRichTextChunks(patch.description) };
  }
  if (patch.tags !== undefined) {
    const hashtagsEntry = findPagePropertyEntry(pageProps, ["Hashtags"]);
    if (!pageProps || hashtagsEntry) {
      if (hashtagsEntry?.[1].type === "multi_select") {
        properties[hashtagsEntry[0]] = {
          multi_select: patch.tags
            .map((t) => ({ name: t.replace(/,/g, "").trim() }))
            .filter((item) => item.name.length > 0),
        };
      } else {
        properties[hashtagsEntry?.[0] ?? "Hashtags"] = {
          rich_text: toRichTextChunks(patch.tags.join(", ")),
        };
      }
    }
  }
  if (patch.affiliate_short_link !== undefined) {
    properties["Link Afiliado"] = {
      rich_text: toRichTextChunks(patch.affiliate_short_link ?? ""),
    };
  }
  if (patch.sub_id !== undefined) {
    properties.SubID = { rich_text: toRichTextChunks(patch.sub_id ?? "") };
  }
  if (patch.price_min !== undefined) {
    const priceEntry = findPagePropertyEntry(
      pageProps,
      ["Preco", "Preço", "Preco Min", "Preço Min", "Price"],
      /^pre[cç]o|^price/i,
    );
    if (priceEntry) {
      const [priceKey, priceProp] = priceEntry;
      if (priceProp.type === "number") {
        properties[priceKey] = { number: patch.price_min };
      } else if (priceProp.type === "rich_text") {
        properties[priceKey] = {
          rich_text: toRichTextChunks(
            patch.price_min !== null ? String(patch.price_min) : "",
          ),
        };
      }
    }
  }
  if (patch.video_url !== undefined) {
    properties["URL Midia"] = {
      rich_text: toRichTextChunks(patch.video_url ?? ""),
    };
  }
  if (patch.feedback_notes !== undefined) {
    properties["Notas Refacao"] = {
      rich_text: toRichTextChunks(patch.feedback_notes ?? ""),
    };
  }

  let updated;
  try {
    updated = await notion.pages.update({
      page_id: id,
      properties,
    });
  } catch (err) {
    const msg = extractNotionErrorMessage(err, "");
    if (
      patch.tags !== undefined &&
      msg.includes("Hashtags") &&
      msg.includes("not a property")
    ) {
      const { Hashtags: _ignored, ...withoutHashtags } = properties;
      void _ignored;
      updated = await notion.pages.update({
        page_id: id,
        properties: withoutHashtags,
      });
    } else {
      throw new Error(msg || "Erro ao atualizar vídeo no Notion.");
    }
  }

  invalidateNotionCache("videos");

  if (
    patch.price_min !== undefined &&
    patch.price_min !== null &&
    retrievedPage
  ) {
    const linkedItemId = extractText(
      getProp(retrievedPage, "ID do Produto"),
    ).trim();
    if (linkedItemId) {
      try {
        const linkedProduct = await getProductById(linkedItemId);
        if (linkedProduct) {
          const productPage = await notion.pages.retrieve({
            page_id: linkedProduct.notion_page_id,
          });
          if (isFullPage(productPage)) {
            const prodPriceEntry = findPagePropertyEntry(
              productPage.properties,
              ["Preço", "Preco", "Preco Min", "Preço Min", "Price"],
              /^pre[cç]o|^price/i,
            );
            if (prodPriceEntry) {
              const [prodPriceKey, prodPriceProp] = prodPriceEntry;
              const prodUpdate: UpdatePageParameters["properties"] = {};
              if (prodPriceProp.type === "number") {
                prodUpdate[prodPriceKey] = { number: patch.price_min };
              } else if (prodPriceProp.type === "rich_text") {
                prodUpdate[prodPriceKey] = {
                  rich_text: toRichTextChunks(String(patch.price_min)),
                };
              }
              if (Object.keys(prodUpdate).length > 0) {
                await notion.pages.update({
                  page_id: linkedProduct.notion_page_id,
                  properties: prodUpdate,
                });
                invalidateNotionCache("products");
              }
            }
          }
        }
      } catch {
        // Não bloqueia salvamento do vídeo caso Produtos não permita atualizar preço
      }
    }
  }

  if (isFullPage(updated)) {
    const mapped = mapNotionPageToVideo(updated);
    const [channels, products] = await Promise.all([
      fetchAllNotionChannels(),
      fetchAllNotionProducts(),
    ]);
    return hydrateVideos([mapped], channels, products)[0];
  }
  return null;
}

export async function getRadarCutoffRules(): Promise<RadarCutoffRules> {
  if (isMockMode()) {
    return { ...getMockStore().radarRules };
  }
  const cache = getCacheState();
  if (cache.radarRules) {
    return { ...cache.radarRules };
  }
  return {
    min_profit_brl: 8,
    min_commission_pct: 10,
    max_price_brl: 350,
    min_sales: 100,
  };
}

export async function saveRadarCutoffRules(
  rules: RadarCutoffRules,
): Promise<RadarCutoffRules> {
  if (isMockMode()) {
    getMockStore().radarRules = { ...rules };
    return { ...rules };
  }
  getCacheState().radarRules = { ...rules };
  return { ...rules };
}

export async function getOpsKpis(): Promise<OpsKpiSummary> {
  const [channels, products, jobs] = await Promise.all([
    getChannels().catch(() => []),
    getProducts({ status: "all" }).catch(() => []),
    getVideoJobs("all").catch(() => []),
  ]);

  const activeChannels = channels.filter((c) => c.status === "active").length;
  const radarOffers = products.filter(
    (p) => p.status === "radar" || p.status === "na_fila",
  );
  const pendingVideos = jobs.filter(
    (j) => j.status === "pending_approval",
  ).length;

  const pipelineProducts = products.filter(
    (p) => p.status === "radar" || p.status === "na_fila",
  );
  const estimatedCommissionBrl = Number(
    pipelineProducts
      .reduce((acc, item) => acc + item.estimated_profit, 0)
      .toFixed(2),
  );

  return {
    activeChannels,
    radarOffersToday: radarOffers.length,
    pendingVideos,
    estimatedCommissionBrl,
  };
}

export async function checkNotionHealth(): Promise<HealthServiceCheck> {
  const mockMode = isMockMode();
  const env = getServerEnv();

  if (mockMode) {
    return {
      id: "notion",
      name: "Notion Database",
      status: "mock",
      latencyMs: 2,
      detail: "Modo Mock ativo — store em memória",
    };
  }

  if (!env.notionApiKey || !env.notionDbProductsId) {
    return {
      id: "notion",
      name: "Notion Database",
      status: "offline",
      latencyMs: null,
      detail: "NOTION_API_KEY ou NOTION_DB_PRODUCTS_ID não configurada",
    };
  }

  const startedAt = Date.now();
  try {
    const notion = new Client({ auth: env.notionApiKey, timeoutMs: 2500 });
    await notion.databases.retrieve({ database_id: env.notionDbProductsId });
    return {
      id: "notion",
      name: "Notion Database",
      status: "online",
      latencyMs: Date.now() - startedAt,
      detail: `Database Produtos conectado (${env.notionDbProductsId.slice(0, 8)}...)`,
    };
  } catch (err) {
    return {
      id: "notion",
      name: "Notion Database",
      status: "offline",
      latencyMs: Date.now() - startedAt,
      detail: err instanceof Error ? err.message : "Falha ao consultar Notion",
    };
  }
}
