import { createHash } from "node:crypto";
import { getVideoJobs } from "@/lib/notion-service";
import type { VideoJob } from "@/types";

const SHOPEE_GRAPHQL_URL = "https://open-api.affiliate.shopee.com.br/graphql";
const ANALYTICS_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutos
const DAYS_WINDOW = 14;

export interface ShopeeAnalyticsSummary {
  totalOrders: number;
  totalCommission: number;
  estimatedCost: number;
  roiPercent: number;
  deltaPercent: number;
}

export interface ShopeeVideoPerformance {
  subId: string;
  title: string;
  thumbnailUrl: string | null;
  orders: number;
  avgCommission: number;
  totalCommission: number;
  roiPercent: number;
}

export interface ShopeeDailyPoint {
  date: string;
  label: string;
  commission: number;
  orders: number;
}

export interface ShopeeAnalyticsResponse {
  configured: boolean;
  summary: ShopeeAnalyticsSummary;
  byVideo: ShopeeVideoPerformance[];
  dailySeries: ShopeeDailyPoint[];
  updatedAt: string;
  warning?: string;
}

interface ShopeeCacheEntry {
  data: ShopeeAnalyticsResponse;
  expiresAt: number;
}

declare global {
  var __opsShopeeAnalyticsCache: ShopeeCacheEntry | undefined;
  var __opsShopeeAnalyticsInflight: Promise<ShopeeAnalyticsResponse> | undefined;
}

interface ShopeeConversionNode {
  purchaseTime?: number;
  conversionStatus?: string;
  totalCommission?: string | number;
  utmContent?: string;
  orders?: Array<{
    orderId?: string;
    orderStatus?: string;
    items?: Array<{
      itemId?: string | number;
      itemName?: string;
      imageUrl?: string;
      itemTotalCommission?: string | number;
    }>;
  }>;
}

interface ShopeeGraphqlResponse {
  data?: {
    conversionReport?: {
      nodes?: ShopeeConversionNode[];
      pageInfo?: {
        hasNextPage?: boolean;
        scrollId?: string;
      };
    };
  };
  errors?: Array<{ message?: string }>;
}

function buildConversionReportQuery(
  purchaseTimeStart: number,
  purchaseTimeEnd: number,
  scrollId?: string,
): string {
  const scrollArg = scrollId ? `, scrollId: ${JSON.stringify(scrollId)}` : "";
  return `{
    conversionReport(
      purchaseTimeStart: ${Math.floor(purchaseTimeStart)},
      purchaseTimeEnd: ${Math.floor(purchaseTimeEnd)},
      limit: 500${scrollArg}
    ) {
      nodes {
        purchaseTime
        conversionStatus
        totalCommission
        utmContent
        orders {
          orderId
          orderStatus
          items {
            itemId
            itemName
            imageUrl
            itemTotalCommission
          }
        }
      }
      pageInfo {
        hasNextPage
        scrollId
      }
    }
  }`;
}

function getEstimatedMonthlyCost(): number {
  const raw = Number(process.env.OPS_MONTHLY_COST_BRL || 84);
  return Number.isFinite(raw) && raw >= 0 ? Number(raw.toFixed(2)) : 84;
}

function formatDateKeySP(ms: number): string {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "America/Sao_Paulo",
  }).formatToParts(new Date(ms));

  const map: Record<string, string> = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }
  return `${map.year}-${map.month}-${map.day}`;
}

function buildEmptyDailySeries(nowMs: number): ShopeeDailyPoint[] {
  const points: ShopeeDailyPoint[] = [];
  for (let i = DAYS_WINDOW - 1; i >= 0; i -= 1) {
    const dayMs = nowMs - i * 86_400_000;
    const dateKey = formatDateKeySP(dayMs);
    const [, month, day] = dateKey.split("-");
    points.push({
      date: dateKey,
      label: `${day}/${month}`,
      commission: 0,
      orders: 0,
    });
  }
  return points;
}

function buildEmptyAnalytics(
  configured: boolean,
  warning?: string,
): ShopeeAnalyticsResponse {
  const nowMs = Date.now();
  return {
    configured,
    summary: {
      totalOrders: 0,
      totalCommission: 0,
      estimatedCost: getEstimatedMonthlyCost(),
      roiPercent: 0,
      deltaPercent: 0,
    },
    byVideo: [],
    dailySeries: buildEmptyDailySeries(nowMs),
    updatedAt: new Date(nowMs).toISOString(),
    ...(warning ? { warning } : {}),
  };
}

function extractSubId(utmContent: string | undefined): string {
  const raw = (utmContent ?? "").trim();
  if (!raw) return "sem_subid";

  const vidMatch = raw.match(/(?:vid|img)_[a-zA-Z0-9_-]+/i);
  if (vidMatch?.[0]) {
    return vidMatch[0];
  }

  const firstSegment = raw.split("-").find((seg) => seg.trim().length > 0);
  return firstSegment?.trim() || raw;
}

function toNumber(val: string | number | undefined): number {
  const num = Number(val ?? 0);
  return Number.isFinite(num) ? num : 0;
}

function isCancelledNode(node: ShopeeConversionNode): boolean {
  const convStatus = (node.conversionStatus ?? "").trim().toUpperCase();
  if (convStatus === "CANCELLED" || convStatus === "INVALID") {
    return true;
  }
  const orders = node.orders ?? [];
  if (
    orders.length > 0 &&
    orders.every(
      (o) => (o.orderStatus ?? "").trim().toUpperCase() === "CANCELLED",
    )
  ) {
    return true;
  }
  return false;
}

async function queryShopeeConversionPage(
  appId: string,
  appSecret: string,
  purchaseTimeStart: number,
  purchaseTimeEnd: number,
  scrollId?: string,
): Promise<{
  nodes: ShopeeConversionNode[];
  hasNextPage: boolean;
  nextScrollId?: string;
}> {
  const timestamp = Math.floor(Date.now() / 1000);
  const query = buildConversionReportQuery(
    purchaseTimeStart,
    purchaseTimeEnd,
    scrollId,
  );
  const payload = JSON.stringify({ query });

  const signature = createHash("sha256")
    .update(`${appId}${timestamp}${payload}${appSecret}`)
    .digest("hex");

  const res = await fetch(SHOPEE_GRAPHQL_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${signature}`,
    },
    body: payload,
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    throw new Error(`Shopee API retornou HTTP ${res.status}`);
  }

  const json = (await res.json()) as ShopeeGraphqlResponse;
  if (Array.isArray(json.errors) && json.errors.length > 0) {
    throw new Error(
      json.errors[0]?.message || "Erro na consulta GraphQL da Shopee.",
    );
  }

  const report = json.data?.conversionReport;
  return {
    nodes: report?.nodes ?? [],
    hasNextPage: Boolean(report?.pageInfo?.hasNextPage),
    nextScrollId: report?.pageInfo?.scrollId,
  };
}

async function fetchShopeeAnalyticsLive(): Promise<ShopeeAnalyticsResponse> {
  const appId = (process.env.SHOPEE_APP_ID ?? "").trim();
  const appSecret = (process.env.SHOPEE_APP_SECRET ?? "").trim();
  const configured = Boolean(appId && appSecret);

  if (!configured) {
    return buildEmptyAnalytics(false);
  }

  const nowMs = Date.now();
  const nowSec = Math.floor(nowMs / 1000);
  const currentStartSec = nowSec - DAYS_WINDOW * 86_400;
  const previousStartSec = nowSec - DAYS_WINDOW * 2 * 86_400;

  let allNodes: ShopeeConversionNode[] = [];
  try {
    let cursor: string | undefined;
    for (let page = 0; page < 3; page += 1) {
      const result = await queryShopeeConversionPage(
        appId,
        appSecret,
        previousStartSec,
        nowSec,
        cursor,
      );
      allNodes = allNodes.concat(result.nodes);
      if (!result.hasNextPage || !result.nextScrollId) break;
      cursor = result.nextScrollId;
    }
  } catch (err) {
    return buildEmptyAnalytics(
      true,
      err instanceof Error
        ? err.message
        : "Não foi possível consultar a API da Shopee agora.",
    );
  }

  const videoJobs: VideoJob[] = await getVideoJobs("all").catch(() => []);
  const jobsBySubId = new Map<string, VideoJob>();
  const jobsByItemId = new Map<string, VideoJob>();
  for (const job of videoJobs) {
    if (job.sub_id) {
      jobsBySubId.set(job.sub_id.trim().toLowerCase(), job);
    }
    if (job.product_item_id) {
      jobsByItemId.set(job.product_item_id.trim(), job);
    }
  }

  const dailySeries = buildEmptyDailySeries(nowMs);
  const dailyMap = new Map<string, ShopeeDailyPoint>();
  for (const point of dailySeries) {
    dailyMap.set(point.date, point);
  }

  interface Bucket {
    subId: string;
    orders: number;
    totalCommission: number;
    fallbackTitle: string | null;
    fallbackThumb: string | null;
    fallbackItemId: string | null;
  }

  const subBuckets = new Map<string, Bucket>();
  let totalOrders = 0;
  let totalCommission = 0;
  let previousOrders = 0;

  for (const node of allNodes) {
    if (isCancelledNode(node)) continue;

    const purchaseSec = Number(node.purchaseTime ?? 0);
    if (!Number.isFinite(purchaseSec) || purchaseSec <= 0) continue;

    if (purchaseSec < currentStartSec) {
      previousOrders += 1;
      continue;
    }

    const commission = toNumber(node.totalCommission);
    totalOrders += 1;
    totalCommission += commission;

    const dateKey = formatDateKeySP(purchaseSec * 1000);
    const dayPoint = dailyMap.get(dateKey);
    if (dayPoint) {
      dayPoint.orders += 1;
      dayPoint.commission = Number((dayPoint.commission + commission).toFixed(2));
    }

    const firstItem = node.orders?.[0]?.items?.[0];
    const subId = extractSubId(node.utmContent);
    const bucketKey = subId.toLowerCase();
    const existing = subBuckets.get(bucketKey);

    if (existing) {
      existing.orders += 1;
      existing.totalCommission += commission;
      if (!existing.fallbackTitle && firstItem?.itemName) {
        existing.fallbackTitle = firstItem.itemName;
      }
      if (!existing.fallbackThumb && firstItem?.imageUrl) {
        existing.fallbackThumb = firstItem.imageUrl;
      }
    } else {
      subBuckets.set(bucketKey, {
        subId,
        orders: 1,
        totalCommission: commission,
        fallbackTitle: firstItem?.itemName ?? null,
        fallbackThumb: firstItem?.imageUrl ?? null,
        fallbackItemId: firstItem?.itemId ? String(firstItem.itemId) : null,
      });
    }
  }

  totalCommission = Number(totalCommission.toFixed(2));
  const estimatedCost = getEstimatedMonthlyCost();

  const roiPercent =
    totalCommission > 0 && estimatedCost > 0
      ? Number((((totalCommission - estimatedCost) / estimatedCost) * 100).toFixed(1))
      : 0;

  const deltaPercent =
    previousOrders > 0
      ? Number((((totalOrders - previousOrders) / previousOrders) * 100).toFixed(1))
      : totalOrders > 0
        ? 100
        : 0;

  const bucketCount = Math.max(subBuckets.size, 1);
  const costSharePerVideo = estimatedCost / bucketCount;

  const byVideo: ShopeeVideoPerformance[] = Array.from(subBuckets.values())
    .map((bucket) => {
      const matchedJob =
        jobsBySubId.get(bucket.subId.toLowerCase()) ??
        (bucket.fallbackItemId
          ? jobsByItemId.get(bucket.fallbackItemId)
          : undefined) ??
        null;

      const roundedTotal = Number(bucket.totalCommission.toFixed(2));
      const avgCommission =
        bucket.orders > 0
          ? Number((roundedTotal / bucket.orders).toFixed(2))
          : 0;
      const videoRoi =
        roundedTotal > 0 && costSharePerVideo > 0
          ? Number(
              (
                ((roundedTotal - costSharePerVideo) / costSharePerVideo) *
                100
              ).toFixed(1),
            )
          : 0;

      return {
        subId: bucket.subId,
        title:
          matchedJob?.title ||
          bucket.fallbackTitle ||
          `Vídeo ${bucket.subId}`,
        thumbnailUrl:
          matchedJob?.thumbnail_url ||
          matchedJob?.product?.image_url ||
          bucket.fallbackThumb ||
          null,
        orders: bucket.orders,
        avgCommission,
        totalCommission: roundedTotal,
        roiPercent: videoRoi,
      };
    })
    .sort((a, b) => b.totalCommission - a.totalCommission || b.orders - a.orders);

  return {
    configured: true,
    summary: {
      totalOrders,
      totalCommission,
      estimatedCost,
      roiPercent,
      deltaPercent,
    },
    byVideo,
    dailySeries,
    updatedAt: new Date(nowMs).toISOString(),
  };
}

export async function getShopeeAnalytics(options?: {
  forceRefresh?: boolean;
}): Promise<ShopeeAnalyticsResponse> {
  const forceRefresh = Boolean(options?.forceRefresh);
  const cached = globalThis.__opsShopeeAnalyticsCache;
  const now = Date.now();

  if (!forceRefresh && cached && cached.expiresAt > now) {
    return cached.data;
  }

  if (!forceRefresh && globalThis.__opsShopeeAnalyticsInflight) {
    return globalThis.__opsShopeeAnalyticsInflight;
  }

  const promise = fetchShopeeAnalyticsLive().then((data) => {
    globalThis.__opsShopeeAnalyticsCache = {
      data,
      expiresAt: Date.now() + ANALYTICS_CACHE_TTL_MS,
    };
    return data;
  });

  globalThis.__opsShopeeAnalyticsInflight = promise;
  try {
    return await promise;
  } finally {
    delete globalThis.__opsShopeeAnalyticsInflight;
  }
}
